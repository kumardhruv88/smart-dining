"""
Single place to build LLM clients.

- Timeouts on every call (a hung Groq request must not hang the chat).
- Automatic fallback to a second model when the primary errors/rate-limits.
- Reasoning models (gpt-oss, qwen3, deepseek-r1) get low reasoning effort and
  extra token headroom, so thinking doesn't eat the answer.
- Returns None when no API key is configured → agents use deterministic replies.
"""
import json
import logging
import re
import time
from typing import Any, Optional

from config import (
    GROQ_API_KEY,
    GROQ_FALLBACK_MODEL,
    GROQ_MODEL,
    LLM_MAX_RETRIES,
    LLM_TIMEOUT_SECONDS,
    REASONING_EFFORT,
)

logger = logging.getLogger(__name__)
_warned_no_key = False

REASONING_PREFIXES = ("openai/gpt-oss", "qwen/qwen3", "deepseek-r1")


def is_reasoning_model(model: str) -> bool:
    return any(model.startswith(p) for p in REASONING_PREFIXES)


def _build(model: str, temperature: float, max_tokens: int, json_mode: bool):
    from langchain_groq import ChatGroq

    kwargs: dict = {}
    if is_reasoning_model(model):
        max_tokens += 1024  # headroom for hidden reasoning tokens
        if model.startswith("openai/gpt-oss"):
            kwargs["reasoning_effort"] = REASONING_EFFORT
        else:
            kwargs["reasoning_format"] = "hidden"
    llm = ChatGroq(
        model=model,
        api_key=GROQ_API_KEY,
        temperature=temperature,
        max_tokens=max_tokens,
        timeout=LLM_TIMEOUT_SECONDS,
        max_retries=LLM_MAX_RETRIES,
    )
    if json_mode:
        kwargs["response_format"] = {"type": "json_object"}
    return llm.bind(**kwargs) if kwargs else llm


def get_llm(temperature: float = 0.5, max_tokens: int = 300, json_mode: bool = False,
            model: Optional[str] = None) -> Optional[Any]:
    global _warned_no_key
    if not GROQ_API_KEY:
        if not _warned_no_key:
            logger.warning("GROQ_API_KEY not set — agents will use deterministic fallbacks.")
            _warned_no_key = True
        return None

    primary_model = model or GROQ_MODEL
    primary = _build(primary_model, temperature, max_tokens, json_mode)
    if GROQ_FALLBACK_MODEL and GROQ_FALLBACK_MODEL != primary_model:
        return primary.with_fallbacks([_build(GROQ_FALLBACK_MODEL, temperature, max_tokens, json_mode)])
    return primary


def clean_text(raw: str) -> str:
    """Strip any leaked <think>…</think> reasoning blocks."""
    return re.sub(r"<think>[\s\S]*?</think>", "", raw or "").strip()


def parse_json_object(raw: str) -> dict:
    """Best-effort extraction of a JSON object from an LLM reply."""
    text = clean_text(raw)
    if not text:
        return {}
    text = re.sub(r"```(?:json)?", "", text).strip()
    try:
        data = json.loads(text)
        return data if isinstance(data, dict) else {}
    except Exception:
        pass
    match = re.search(r"\{[\s\S]*\}", text)
    if match:
        try:
            data = json.loads(match.group(0))
            return data if isinstance(data, dict) else {}
        except Exception:
            pass
    return {}


async def probe_models(models: list[str]) -> dict:
    """Diagnostics: list models the key can access and test-call each given model."""
    import httpx
    from langchain_core.messages import HumanMessage, SystemMessage

    report: dict = {"available": [], "tests": {}}
    if not GROQ_API_KEY:
        report["error"] = "GROQ_API_KEY not set"
        return report
    try:
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.get("https://api.groq.com/openai/v1/models",
                            headers={"Authorization": f"Bearer {GROQ_API_KEY}"})
            if r.status_code == 200:
                report["available"] = sorted(m["id"] for m in r.json().get("data", []))
            else:
                report["modelsError"] = f"HTTP {r.status_code}: {r.text[:200]}"
    except Exception as e:
        report["modelsError"] = repr(e)

    for m in dict.fromkeys(models):
        started = time.perf_counter()
        try:
            llm = _build(m, 0.0, 60, json_mode=True)
            resp = await llm.ainvoke([
                SystemMessage(content='Reply with JSON {"ok": true}'),
                HumanMessage(content="ping"),
            ])
            report["tests"][m] = {"ok": bool(parse_json_object(str(resp.content))),
                                  "ms": int((time.perf_counter() - started) * 1000),
                                  "sample": clean_text(str(resp.content))[:80]}
        except Exception as e:
            report["tests"][m] = {"ok": False, "error": repr(e)[:300]}
    return report
