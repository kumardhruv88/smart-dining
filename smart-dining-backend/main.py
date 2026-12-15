"""
Smart Dining AI service (FastAPI).

Endpoints
  GET  /                 service info (also stops HF's "/" probes from 404-ing)
  GET  /health           liveness + menu/vector status
  POST /chat             JSON reply (orchestrator pipeline)
  GET  /stream           same pipeline, streamed as SSE (word-by-word + meta)
  POST /validate-order   deterministic cart validation (used by Next.js order API)
  POST /upsell-check     rule-based upsell suggestion
  POST /set-order-flow   "chat" | "traditional" checkout flow marker
  POST /admin/reload-menu  force menu re-sync (requires x-internal-key)
"""
import asyncio
import json
import logging
import secrets
import time
from contextlib import asynccontextmanager
from typing import AsyncGenerator

from fastapi import FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel

from agents.order_validation_agent import run_order_validation
from agents.orchestrator import run_orchestrator
from agents.upsell_agent import check_upsell_triggers
from config import ALLOWED_ORIGINS, GROQ_API_KEY, GROQ_MODEL, INTERNAL_API_KEY, MENU_REFRESH_SECONDS, NEXT_PUBLIC_APP_URL
from memory.session_memory import SessionMemory, close_redis, get_redis
from models.schemas import ChatRequest, ChatResponse
from tools import menu_tools

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s — %(message)s")
logger = logging.getLogger("smart-dining-ai")
STARTED_AT = time.time()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    logger.info(f"Starting AI service (menu source: {NEXT_PUBLIC_APP_URL}/api/menu, model: {GROQ_MODEL})")
    if not GROQ_API_KEY:
        logger.warning("GROQ_API_KEY is missing — running in deterministic (no-LLM) mode.")
    await menu_tools.load_menu()
    await get_redis()
    refresher = asyncio.create_task(menu_tools.menu_refresh_loop(MENU_REFRESH_SECONDS))
    logger.info(f"AI service ready: {menu_tools.menu_status()}")
    yield
    refresher.cancel()
    await close_redis()


app = FastAPI(title="Smart Dining AI Service", version="2.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled(request: Request, exc: Exception):
    logger.exception(f"Unhandled error on {request.url.path}: {exc!r}")
    return JSONResponse(status_code=500, content={
        "message": "Sorry, I hit a snag. Please try again in a moment.",
        "suggestions": [], "agentUsed": "error",
    })


@app.get("/")
async def root():
    return {"service": "smart-dining-ai", "version": app.version, "docs": "/docs", "health": "/health"}


@app.get("/health")
async def health_check():
    status = menu_tools.menu_status()
    redis_ok = (await get_redis()) is not None
    return {
        "status": "ok" if status["items"] else "degraded",
        "agents": 9,
        "vectorStore": status["vectorStore"],
        "menu": status,
        "redis": "connected" if redis_ok else "in-memory-fallback",
        "llm": "configured" if GROQ_API_KEY else "missing-key (deterministic mode)",
        "uptimeSeconds": int(time.time() - STARTED_AT),
    }


@app.post("/chat", response_model=ChatResponse)
async def chat_endpoint(req: ChatRequest):
    return await run_orchestrator(req)


def _sse(data) -> str:
    return f"data: {json.dumps(data, ensure_ascii=False)}\n\n"


@app.get("/stream")
async def stream_chat(
    message: str = Query(..., max_length=2000),
    sessionId: str = Query(..., max_length=100),
    tableId: str = Query(..., max_length=20),
    timeOfDay: str = Query("lunch"),
    cartSummary: str = Query("[]"),
    preferences: str = Query("{}"),
    language: str = Query("", max_length=20),
):
    """
    SSE protocol (unchanged for the frontend):
      data: "<token>"                       text chunks (JSON string)
      data: "{\"__json_meta\": {...}}"      suggestions / action / clearCart / quickReplies
      data: [DONE]
    """
    try:
        cart = json.loads(cartSummary)
    except Exception:
        cart = []
    try:
        prefs = json.loads(preferences)
        prefs = prefs if isinstance(prefs, dict) else {}
    except Exception:
        prefs = {}

    req = ChatRequest(message=message, sessionId=sessionId, tableId=tableId,
                      timeOfDay=timeOfDay, cartSummary=cart, preferences=prefs,
                      language=language or None)

    async def events():
        try:
            resp = await run_orchestrator(req)
        except Exception as e:
            logger.exception(f"/stream pipeline failed: {e!r}")
            yield _sse("Sorry, I hit a snag. Please try again in a moment.")
            yield "data: [DONE]\n\n"
            return
        words = resp.message.split(" ")
        for i, word in enumerate(words):
            yield _sse(word if i == len(words) - 1 else word + " ")
            await asyncio.sleep(0.012)
        meta = {
            "suggestions": [s.model_dump() for s in resp.suggestions],
            "quickReplies": resp.quickReplies,
            "agentUsed": resp.agentUsed,
            "traceId": resp.traceId,
        }
        if resp.action:
            meta["action"] = resp.action
        if resp.clearCart:
            meta["clearCart"] = True
        yield _sse(json.dumps({"__json_meta": meta}, ensure_ascii=False))
        yield "data: [DONE]\n\n"

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


class ValidateOrderReq(BaseModel):
    sessionId: str
    cartItems: list
    tableId: str = ""


@app.post("/validate-order")
async def validate_order(req: ValidateOrderReq):
    result = await run_order_validation(req.cartItems, req.sessionId)
    result.pop("items", None)
    return result


class SetOrderFlowReq(BaseModel):
    sessionId: str
    flow: str


@app.post("/set-order-flow")
async def set_order_flow(req: SetOrderFlowReq):
    if req.flow not in ("chat", "traditional"):
        raise HTTPException(400, "flow must be 'chat' or 'traditional'")
    await SessionMemory.update(req.sessionId, "order_flow", req.flow)
    return {"status": "ok"}


class UpsellCheckReq(BaseModel):
    sessionId: str
    lastAddedItemId: str = ""
    cartItems: list
    cartTotal: float
    timeOfDay: str


@app.post("/upsell-check")
async def upsell_endpoint(req: UpsellCheckReq):
    last_item = None
    if req.lastAddedItemId:
        item = menu_tools.get_item(req.lastAddedItemId)
        last_item = {"id": req.lastAddedItemId, "name": item.name if item else "that"}
    mem = await SessionMemory.get(req.sessionId)
    suggestion = await check_upsell_triggers(req.cartItems, req.cartTotal, req.timeOfDay,
                                             last_added_item=last_item, skip_ids=set(mem.get("upsell_offered") or []))
    if suggestion:
        offered = set(mem.get("upsell_offered") or []) | {suggestion["itemId"]}
        await SessionMemory.update(req.sessionId, "upsell_offered", list(offered))
    return {"suggestion": suggestion}


@app.get("/diagnostics/llm")
async def llm_diagnostics(x_internal_key: str = Header(default="")):
    """Lists Groq models this key can use and test-calls each configured model."""
    if INTERNAL_API_KEY and not secrets.compare_digest(x_internal_key, INTERNAL_API_KEY):
        raise HTTPException(403, "forbidden")
    from config import GROQ_FALLBACK_MODEL, NLU_MODEL
    from core.llm import probe_models
    report = await probe_models([GROQ_MODEL, NLU_MODEL, GROQ_FALLBACK_MODEL])
    report["configured"] = {"GROQ_MODEL": GROQ_MODEL, "NLU_MODEL": NLU_MODEL, "GROQ_FALLBACK_MODEL": GROQ_FALLBACK_MODEL}
    return report


@app.post("/admin/reload-menu")
async def reload_menu(x_internal_key: str = Header(default="")):
    if not INTERNAL_API_KEY or not secrets.compare_digest(x_internal_key, INTERNAL_API_KEY):
        raise HTTPException(403, "forbidden")
    await menu_tools.load_menu()
    return menu_tools.menu_status()
