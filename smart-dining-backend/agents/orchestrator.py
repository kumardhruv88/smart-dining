"""
Orchestrator — the single conversational pipeline used by /chat and /stream.

    message
      │
      ▼
  [1] Input guardrails ── blocked? → safe canned reply
      │
  [2] Context: cart (normalised), session memory, history
      │
  [3] NLU (rules → LLM)  →  intent resolution (fix ambiguous intents)
      │
  [4] Route to agent / tool handler
      │
  [5] Output guardrails (grounding, diet safety, PII, leak checks)
      │
  [6] Persist memory (history, preferences, sentiment) in background
      │
      ▼
  ChatResponse

Transactional steps (cart, checkout, OTP, order) decide the *facts*
deterministically; a persona layer (core/persona.humanize) then rewrites the
wording warmly in the guest's chosen language, and falls back to the template
if any fact (dish, quantity, amount, phone, order code) would be lost.
"""
import asyncio
import difflib
import logging
import re
import time
import uuid
from dataclasses import dataclass, field

from agents.context_memory_agent import update_context
from agents.greeter_agent import run_greeter
from agents.group_coordinator_agent import run_group_coordinator
from agents.nlu_agent import run_nlu
from agents.order_validation_agent import run_order_validation
from agents.recommendation_agent import run_recommendation
from agents.sentiment_agent import monitor_sentiment
from agents.upsell_agent import check_upsell_triggers
from config import HUMANIZE_REPLIES, RESTAURANT_NAME
from core.persona import PLACEHOLDER, TEMPLATE_LANGUAGES, humanize, normalize_language
from guardrails.input_guard import check_input, mask_phone, redact
from guardrails.output_guard import guard_output
from memory.session_memory import SessionMemory, format_history
from models.schemas import ChatRequest, ChatResponse, NLUResult, Suggestion
from tools import menu_tools
from tools.cart_tools import add_to_cart, get_cart, normalize_cart_items, remove_from_cart
from tools.checkout_tools import get_order_status, place_order_via_chat, send_otp_via_chat, verify_otp_via_chat

logger = logging.getLogger(__name__)
_background: set = set()


def _spawn(coro) -> None:
    """Fire-and-forget with a strong reference so the task isn't GC'd mid-flight."""
    task = asyncio.create_task(coro)
    _background.add(task)
    task.add_done_callback(_background.discard)


# ─────────────────────────────────────────────────────────────────────────────
# Copy (English / Hinglish)
# ─────────────────────────────────────────────────────────────────────────────

COPY = {
    "added": {"english": "Added {qty} x {name} to your cart.", "hinglish": "{qty} x {name} cart mein add kar diya.",
              "telugu-english": "{qty} x {name} cart lo add chesanu."},
    "already": {"english": "{name} is already in your cart, so I've updated it to {qty}.", "hinglish": "{name} pehle se cart mein hai, quantity {qty} kar di.",
                "telugu-english": "{name} already cart lo undi, quantity {qty} chesanu."},
    "not_found": {"english": "I couldn't find \"{name}\" on our menu. Did you mean one of these?", "hinglish": "\"{name}\" menu mein nahi mila. Inme se koi chahiye?",
                  "telugu-english": "\"{name}\" menu lo dorakaledu. Ivi emaina kavala?"},
    "add_failed": {"english": "I couldn't add {name} right now. Please use the Add button on the menu.", "hinglish": "{name} abhi add nahi ho paya. Menu pe Add button use karo.",
                   "telugu-english": "{name} ippudu add avvaledu. Menu lo Add button vaadandi."},
    "removed_all": {"english": "Done, I've cleared your cart ({names}).", "hinglish": "Ho gaya, cart khaali kar diya ({names}).",
                    "telugu-english": "Ayyindi, cart khaali chesanu ({names})."},
    "remove_failed": {"english": "I couldn't remove {name} just now. You can remove it from the cart screen.",
                      "hinglish": "{name} abhi hata nahi paayi. Cart screen se hata sakte ho.",
                      "telugu-english": "{name} ippudu teeseyalekapoyanu. Cart screen nunchi teeseyandi."},
    "cart_already_empty": {"english": "Your cart is already empty.", "hinglish": "Cart pehle se khaali hai.",
                           "telugu-english": "Cart already khaali ga undi."},
    "cart_now": {"english": "Your cart now:\n{summary}", "hinglish": "Ab aapka cart:\n{summary}", "telugu-english": "Ippudu mee cart:\n{summary}"},
    "removed": {"english": "Removed {name} from your cart.", "hinglish": "{name} cart se hata diya.", "telugu-english": "{name} cart nunchi teesesanu."},
    "not_in_cart": {"english": "{name} isn't in your cart.", "hinglish": "{name} cart mein nahi hai.", "telugu-english": "{name} cart lo ledu."},
    "cart_empty": {"english": "Your cart is empty. Would you like some suggestions?", "hinglish": "Cart abhi khaali hai. Kuch suggest karun?",
                   "telugu-english": "Cart khaali ga undi. Emaina suggest cheyyana?"},
    "cart_view": {"english": "Here's your cart:\n{summary}", "hinglish": "Aapka cart:\n{summary}", "telugu-english": "Mee cart:\n{summary}"},
    "ask_phone": {"english": "Here's your order:\n{summary}\n\nShare your 10-digit mobile number and I'll send an OTP to confirm.",
                  "hinglish": "Aapka order:\n{summary}\n\nConfirm karne ke liye apna 10-digit mobile number bhejo, OTP aayega.",
                  "telugu-english": "Mee order:\n{summary}\n\nConfirm cheyyadaniki mee 10-digit mobile number ivvandi, OTP vastundi."},
    "otp_sent": {"english": "OTP sent to {phone}. Type the code here to place your order.", "hinglish": "{phone} pe OTP bhej diya. Code yahan type karo.",
                 "telugu-english": "{phone} ki OTP pampanu. Code ikkada type cheyyandi."},
    "otp_failed": {"english": "I couldn't send an OTP: {reason}", "hinglish": "OTP nahi bhej paaye: {reason}", "telugu-english": "OTP pampalekapoyanu: {reason}"},
    "need_phone": {"english": "Please share your mobile number first so I can send you an OTP.", "hinglish": "Pehle apna mobile number bhejo, phir OTP aayega.",
                   "telugu-english": "Mundu mee mobile number ivvandi, taruvata OTP vastundi."},
    "order_ok": {"english": "Order #{short} confirmed. Estimated time: about {wait} min. Opening your order summary.",
                 "hinglish": "Order #{short} confirm ho gaya. Lagbhag {wait} min. Order summary khol rahi hoon.",
                 "telugu-english": "Order #{short} confirm ayyindi. Sumaru {wait} min. Order summary open chestunnanu."},
    "traditional": {"english": "You're checking out from the menu. Please finish there.", "hinglish": "Aap menu se checkout kar rahe ho, wahi complete karo.",
                    "telugu-english": "Meeru menu nunchi checkout chestunnaru, akkade complete cheyyandi."},
    "waiter": {"english": "I've informed the staff. Someone will be at table {table} shortly.", "hinglish": "Staff ko bata diya. Table {table} pe koi abhi aa raha hai.",
               "telugu-english": "Staff ki cheppanu. Table {table} ki twaralo vastaru."},
    "bill": {"english": "I've asked the staff to bring the bill to table {table}.", "hinglish": "Table {table} pe bill bhej rahe hain.",
             "telugu-english": "Table {table} ki bill tisukostaru."},
    "no_order": {"english": "You haven't placed an order yet. Shall I help you choose?", "hinglish": "Abhi tak order nahi hua. Kuch suggest karun?",
                 "telugu-english": "Inka order cheyyaledu. Emaina suggest cheyyana?"},
    "status": {"english": "Your order #{short} is {status}. {eta}", "hinglish": "Aapka order #{short} {status} hai. {eta}",
               "telugu-english": "Mee order #{short} {status}. {eta}"},
    "frustrated": {"english": "Sorry about that. Let's keep it simple: ", "hinglish": "Sorry. Simple rakhte hain: ", "telugu-english": "Sorry. Simple ga chuddam: "},
}

STATUS_LABELS = {
    "PENDING": "received by the kitchen", "CONFIRMED": "confirmed", "PREPARING": "being prepared",
    "READY": "ready and on its way", "DELIVERED": "served. Enjoy your meal!",
}


def t(key: str, lang: str, **kw) -> str:
    variants = COPY[key]
    return variants.get(lang, variants["english"]).format(**kw)


# Agents whose replies come from fixed templates and benefit from the persona rewrite
TEMPLATE_AGENTS = {"cart_agent", "checkout_agent", "order_agent", "service_agent", "upsell_agent"}
_DETAIL_LINE = re.compile(r"^\s*(•|-\s|subtotal|total|estimated)", re.I)
_FACT_PATTERNS = [
    re.compile(r"#[A-Z0-9]{4,}"),            # order codes
    re.compile(r"\b\d*\*{2,}\d+\b"),          # masked phone
    re.compile(r"₹\s?\d[\d,]*"),             # amounts
    re.compile(r"\b\d+\b"),                  # quantities, minutes, table numbers
]


def _extract_facts(text: str) -> list[str]:
    facts: list[str] = []
    for pat in _FACT_PATTERNS:
        for m in pat.findall(text):
            if m not in facts and not any(m in f for f in facts):
                facts.append(m)
    lowered = text.lower()
    for item in menu_tools.MENU_CACHE:
        if item.name.lower() in lowered and item.name not in facts:
            facts.append(item.name)
    return facts


async def humanize_response(ctx: "TurnContext", response: ChatResponse) -> ChatResponse:
    """Rewrite a template reply in Zara's voice without changing any fact."""
    text = response.message or ""
    lines = text.split("\n")
    detail_idx = [i for i, ln in enumerate(lines) if _DETAIL_LINE.match(ln)]
    block = ""
    template = text
    if detail_idx:
        first, last = detail_idx[0], detail_idx[-1]
        if last - first + 1 != len(detail_idx):
            return response  # non-contiguous details: keep the safe template
        block = "\n".join(lines[first:last + 1])
        # drop a lone lead-in line ("Here's your order:") — the LLM writes its own
        before = lines[:first]
        if before and before[-1].rstrip().endswith(":") and len(before[-1]) < 40:
            before = before[:-1]
        template = "\n".join(before + [PLACEHOLDER] + lines[last + 1:]).strip()
    facts = _extract_facts(template.replace(PLACEHOLDER, ""))
    situation = f"{response.agentUsed.replace('_', ' ')} handled intent {ctx.nlu.intent}"
    response.message = await humanize(template, ctx.lang, situation, facts, guest_message=ctx.text[:200], block=block)
    return response


def cart_summary_text(items: list) -> str:
    lines = [f"• {i['name']} ×{i['quantity']} — ₹{i['price'] * i['quantity']:.0f}" for i in items]
    total = sum(i["price"] * i["quantity"] for i in items)
    return "\n".join(lines) + f"\nSubtotal: ₹{total:.0f} (+ GST)"


# ─────────────────────────────────────────────────────────────────────────────
# Context
# ─────────────────────────────────────────────────────────────────────────────

@dataclass
class TurnContext:
    req: ChatRequest
    text: str
    trace_id: str
    nlu: NLUResult
    cart: list
    cart_total: float
    prefs: dict
    mem: dict
    history: list
    lang: str
    flags: set = field(default_factory=set)

    @property
    def cart_ids(self) -> set:
        return {c["itemId"] for c in self.cart}


def _parse_cart(summary) -> tuple[list, float]:
    if isinstance(summary, dict):
        items = normalize_cart_items(summary.get("items", []))
        total = float(summary.get("subtotal") or summary.get("total") or 0)
    else:
        items = normalize_cart_items(summary or [])
        total = 0.0
    if not total:
        total = sum(i["price"] * i["quantity"] for i in items)
    return items, total


def resolve_intent(nlu: NLUResult, history: list) -> NLUResult:
    """Fix ambiguous classifications using simple, auditable rules."""
    name = (nlu.entities.get("item_name") or "").lower().strip()
    generic = {"", "this", "it", "item", "this item", "that", "everything", "all", "order", "current_item", "ise", "wahi"}
    if nlu.intent == "ADD_ITEM" and name in generic:
        # "add it" → the last dish Zara suggested, else treat as checkout
        nlu.intent = "CHECKOUT" if nlu.entities.get("also_checkout") or name in {"order", "everything", "all"} else "ADD_ITEM"
    if nlu.intent == "GREET" and history:
        nlu.intent = "RECOMMEND"
    return nlu


# ─────────────────────────────────────────────────────────────────────────────
# Handlers
# ─────────────────────────────────────────────────────────────────────────────

async def handle_greet(ctx: TurnContext) -> ChatResponse:
    return await run_greeter(ctx.text, ctx.lang, ctx.req.timeOfDay, RESTAURANT_NAME)


async def handle_recommend(ctx: TurnContext) -> ChatResponse:
    resp = await run_recommendation(ctx.text, ctx.req.timeOfDay, ctx.prefs, ctx.cart, ctx.lang, ctx.history, RESTAURANT_NAME)
    if resp.suggestions:
        await SessionMemory.update(ctx.req.sessionId, "last_suggested", [s.itemId for s in resp.suggestions])
    if not resp.quickReplies:
        resp.quickReplies = ["Something lighter", "Make it spicy", "What goes with this?"]
    return resp


async def handle_add_item(ctx: TurnContext) -> ChatResponse:
    sid = ctx.req.sessionId
    raw_name = (ctx.nlu.entities.get("item_name") or "").strip()
    qty = int(ctx.nlu.entities.get("quantity") or 1)

    item, confidence = (None, 0.0)
    if raw_name.lower() in {"", "this", "it", "that", "this item", "current_item", "ise", "wahi"}:
        last = ctx.mem.get("last_suggested") or []
        item = menu_tools.get_item(last[0]) if last else None
        confidence = 1.0 if item else 0.0
    else:
        item, confidence = menu_tools.find_item_by_name(raw_name)

    if item is None or confidence < 0.7:
        candidates = menu_tools.name_candidates(raw_name or ctx.text)
        return ChatResponse(
            message=t("not_found", ctx.lang, name=raw_name or ctx.text),
            suggestions=[Suggestion(itemId=c.id, name=c.name, price=c.price, reason="Closest match", imageUrl=c.imageUrl) for c in candidates],
            agentUsed="cart_agent",
        )

    existing = next((c for c in ctx.cart if c["itemId"] == item.id), None)
    ok, _err = await add_to_cart(sid, item.id, qty)
    if not ok:
        return ChatResponse(message=t("add_failed", ctx.lang, name=item.name), agentUsed="cart_agent")

    new_cart = ctx.cart + ([] if existing else [{"itemId": item.id, "name": item.name, "price": item.price, "quantity": qty}])
    if existing:
        msg = t("already", ctx.lang, name=item.name, qty=existing["quantity"] + qty)
    else:
        msg = t("added", ctx.lang, qty=qty, name=item.name)

    if ctx.nlu.entities.get("also_checkout"):
        ctx.cart = new_cart
        checkout = await handle_checkout(ctx)
        checkout.message = f"{msg}\n\n{checkout.message}"
        checkout.action = checkout.action or "cart_updated"
        return checkout

    declined = set(ctx.mem.get("upsell_offered") or [])
    upsell = await check_upsell_triggers(new_cart, ctx.cart_total + item.price * qty, ctx.req.timeOfDay,
                                         last_added_item={"id": item.id, "name": item.name}, skip_ids=declined)
    suggestions = []
    if upsell:
        msg += f"\n\n{upsell['message']}"
        suggestions.append(Suggestion(itemId=upsell["itemId"], name=upsell["name"], price=upsell["price"],
                                      reason="Pairs well", imageUrl=upsell.get("imageUrl", "")))
        await SessionMemory.update(sid, "upsell_offered", list(declined | {upsell["itemId"]}))
    return ChatResponse(message=msg, suggestions=suggestions, action="cart_updated", agentUsed="cart_agent",
                        quickReplies=["Place order", "Add something else", "Show my cart"])


def _match_cart_entry(name: str, cart: list) -> dict | None:
    """Find which cart line the guest means: menu match first, then fuzzy match on cart names only."""
    if not name or not cart:
        return None
    item, conf = menu_tools.find_item_by_name(name)
    if item and conf >= 0.6:
        hit = next((c for c in cart if c["itemId"] == item.id), None)
        if hit:
            return hit
    q = name.lower().strip()
    for c in cart:
        if q in c["name"].lower() or c["name"].lower() in q:
            return c
    names = {c["name"].lower(): c for c in cart}
    close = difflib.get_close_matches(q, list(names), n=1, cutoff=0.6)
    return names[close[0]] if close else None


async def handle_remove_item(ctx: TurnContext) -> ChatResponse:
    """
    Remove one dish, the last-added dish or everything; then (optionally) add a
    replacement in the same turn and show the updated cart. Removal always runs
    first so "hata do aur X add karo" behaves exactly as the guest expects.
    """
    sid = ctx.req.sessionId
    ents = ctx.nlu.entities
    live = normalize_cart_items(await get_cart(sid)) or ctx.cart
    raw_name = (ents.get("item_name") or "").strip()

    if ents.get("remove_all"):
        targets = list(live)
    elif ents.get("remove_last"):
        targets = live[-1:]
    else:
        hit = _match_cart_entry(raw_name, live)
        targets = [hit] if hit else []

    removed, failed = [], []
    for entry in targets:
        ok = bool(entry.get("cartItemId")) and await remove_from_cart(sid, entry["cartItemId"])
        (removed if ok else failed).append(entry)
    removed_ids = {e["itemId"] for e in removed}
    remaining = [c for c in live if c["itemId"] not in removed_ids]

    parts: list[str] = []
    if removed:
        if ents.get("remove_all") and not failed:
            parts.append(t("removed_all", ctx.lang, names=", ".join(e["name"] for e in removed)))
        else:
            parts.append(t("removed", ctx.lang, name=", ".join(e["name"] for e in removed)))
    elif ents.get("remove_all") and not live:
        parts.append(t("cart_already_empty", ctx.lang))
    elif not failed:
        parts.append(t("not_in_cart", ctx.lang, name=raw_name or "That dish"))
    if failed:
        parts.append(t("remove_failed", ctx.lang, name=", ".join(e["name"] for e in failed)))

    suggestions: list[Suggestion] = []
    action = "cart_updated" if removed else None

    # Replacement dish requested in the same message → add it now
    add_name = (ents.get("add_item_name") or "").strip()
    if add_name:
        item, conf = menu_tools.find_item_by_name(add_name)
        if item is None or conf < 0.7:
            parts.append(t("not_found", ctx.lang, name=add_name))
            suggestions = [Suggestion(itemId=c.id, name=c.name, price=c.price, reason="Closest match", imageUrl=c.imageUrl)
                           for c in menu_tools.name_candidates(add_name)]
        else:
            qty = int(ents.get("add_quantity") or 1)
            ok, _ = await add_to_cart(sid, item.id, qty)
            if ok:
                action = "cart_updated"
                existing = next((c for c in remaining if c["itemId"] == item.id), None)
                if existing:
                    existing["quantity"] += qty
                    parts.append(t("already", ctx.lang, name=item.name, qty=existing["quantity"]))
                else:
                    remaining.append({"itemId": item.id, "name": item.name, "price": item.price, "quantity": qty})
                    parts.append(t("added", ctx.lang, qty=qty, name=item.name))
                suggestions = [Suggestion(itemId=item.id, name=item.name, price=item.price, reason="Just added",
                                          imageUrl=item.imageUrl)]
                await SessionMemory.update(sid, "last_suggested", [item.id])
            else:
                parts.append(t("add_failed", ctx.lang, name=item.name))

    # Show where the cart stands now
    if action == "cart_updated":
        if remaining:
            parts.append(t("cart_now", ctx.lang, summary=cart_summary_text(remaining)))
        else:
            parts.append(t("cart_empty", ctx.lang))
    ctx.cart = remaining

    quick = ["Place order", "Add something else", "Show my cart"] if remaining else ["Show bestsellers", "Veg options"]
    if not removed and not add_name and live and not failed:
        quick = [f"Remove {c['name']}" for c in live[:3]]
    return ChatResponse(message="\n\n".join(parts), suggestions=suggestions, action=action,
                        agentUsed="cart_agent", quickReplies=quick)


async def handle_view_cart(ctx: TurnContext) -> ChatResponse:
    items = normalize_cart_items(await get_cart(ctx.req.sessionId)) or ctx.cart
    if not items:
        return ChatResponse(message=t("cart_empty", ctx.lang), agentUsed="cart_agent",
                            quickReplies=["Show bestsellers", "Veg options"])
    return ChatResponse(message=t("cart_view", ctx.lang, summary=cart_summary_text(items)), agentUsed="cart_agent",
                        quickReplies=["Place order", "What goes with this?"])


async def handle_upsell(ctx: TurnContext) -> ChatResponse:
    name = ctx.nlu.entities.get("item_name")
    base = menu_tools.find_item_by_name(name)[0] if name else None
    if base is None and ctx.cart:
        base = menu_tools.get_item(ctx.cart[-1]["itemId"])
    if base:
        comps = [c for c in menu_tools.get_complementary(base.id) if c.id not in ctx.cart_ids][:3]
        if comps:
            return ChatResponse(
                message=f"These go great with {base.name}:",
                suggestions=[Suggestion(itemId=c.id, name=c.name, price=c.price, reason="Perfect pairing", imageUrl=c.imageUrl) for c in comps],
                agentUsed="upsell_agent",
            )
    upsell = await check_upsell_triggers(ctx.cart, ctx.cart_total, ctx.req.timeOfDay, intent="UPSELL_CHECK")
    if upsell:
        return ChatResponse(message=upsell["message"], agentUsed="upsell_agent", suggestions=[
            Suggestion(itemId=upsell["itemId"], name=upsell["name"], price=upsell["price"], reason="Pairs well", imageUrl=upsell.get("imageUrl", ""))])
    return await handle_recommend(ctx)


async def handle_group(ctx: TurnContext) -> ChatResponse:
    size = int(ctx.nlu.entities.get("group_size") or ctx.mem.get("group_size") or 4)
    return await run_group_coordinator(ctx.text, ctx.cart, size, ctx.prefs, ctx.lang, RESTAURANT_NAME)


async def handle_checkout(ctx: TurnContext) -> ChatResponse:
    sid = ctx.req.sessionId
    if ctx.mem.get("order_flow") == "traditional":
        return ChatResponse(message=t("traditional", ctx.lang), agentUsed="checkout_agent")
    await SessionMemory.update(sid, "order_flow", "chat")

    validation = await run_order_validation(ctx.cart, sid)
    if not validation["valid"]:
        return ChatResponse(message="Before we place it:\n" + "\n".join(f"• {i}" for i in validation["issues"]),
                            agentUsed="checkout_agent", quickReplies=["Show bestsellers"])

    summary = cart_summary_text(validation["items"])
    summary += f"\nEstimated prep time: ~{validation['estimated_wait_minutes']} min"
    phone = ctx.mem.get("checkout_phone")
    if phone:
        res = await send_otp_via_chat(phone)
        if res["success"]:
            return ChatResponse(message=f"Here's your order:\n{summary}\n\n" + t("otp_sent", ctx.lang, phone=mask_phone(phone)),
                                agentUsed="checkout_agent")
    return ChatResponse(message=t("ask_phone", ctx.lang, summary=summary), agentUsed="checkout_agent")


async def handle_collect_phone(ctx: TurnContext) -> ChatResponse:
    phone = ctx.nlu.entities["phone"]
    res = await send_otp_via_chat(phone)
    if not res["success"]:
        return ChatResponse(message=t("otp_failed", ctx.lang, reason=res.get("message", "")), agentUsed="checkout_agent")
    await SessionMemory.update(ctx.req.sessionId, "checkout_phone", phone)
    return ChatResponse(message=t("otp_sent", ctx.lang, phone=mask_phone(phone)), agentUsed="checkout_agent")


async def handle_verify_otp(ctx: TurnContext) -> ChatResponse:
    sid = ctx.req.sessionId
    phone = ctx.mem.get("checkout_phone")
    if not phone:
        return ChatResponse(message=t("need_phone", ctx.lang), agentUsed="checkout_agent")
    res = await verify_otp_via_chat(phone, ctx.nlu.entities["otp"])
    if not res["success"]:
        return ChatResponse(message=res["message"], agentUsed="checkout_agent")
    order = await place_order_via_chat(sid, ctx.mem.get("customer_name") or "Guest", phone, res["token"], ctx.req.tableId)
    if not order["success"]:
        return ChatResponse(message=order["message"], agentUsed="checkout_agent")
    await SessionMemory.update_many(sid, {"last_order_id": order["orderId"], "order_flow": None})
    return ChatResponse(
        message=t("order_ok", ctx.lang, short=order["orderId"][:8].upper(), wait=order["estimatedWait"]),
        action=f"redirect:{order['redirectUrl']}", redirectUrl=order["redirectUrl"],
        clearCart=True, agentUsed="checkout_agent",
    )


async def handle_order_status(ctx: TurnContext) -> ChatResponse:
    order_id = ctx.mem.get("last_order_id")
    if not order_id:
        return ChatResponse(message=t("no_order", ctx.lang), agentUsed="order_agent")
    order = await get_order_status(order_id)
    status = (order or {}).get("status", "PENDING")
    eta = "" if status in ("READY", "DELIVERED") else "It usually takes about 20 minutes from ordering."
    return ChatResponse(message=t("status", ctx.lang, short=order_id[:8].upper(), status=STATUS_LABELS.get(status, status.lower()), eta=eta),
                        agentUsed="order_agent", quickReplies=["Call waiter", "Add a dessert"])


async def handle_call_waiter(ctx: TurnContext) -> ChatResponse:
    reason = ctx.nlu.entities.get("reason", "assistance")
    await SessionMemory.update(ctx.req.sessionId, "waiter_requested_at", int(time.time()))
    key = "bill" if reason == "bill" else "waiter"
    return ChatResponse(message=t(key, ctx.lang, table=ctx.req.tableId), action=f"call_waiter:{reason}", agentUsed="service_agent")


HANDLERS = {
    "GREET": handle_greet,
    "RECOMMEND": handle_recommend,
    "FALLBACK": handle_recommend,
    "ADD_ITEM": handle_add_item,
    "REMOVE_ITEM": handle_remove_item,
    "VIEW_CART": handle_view_cart,
    "UPSELL_CHECK": handle_upsell,
    "GROUP_MERGE": handle_group,
    "CHECKOUT": handle_checkout,
    "COLLECT_PHONE": handle_collect_phone,
    "VERIFY_OTP": handle_verify_otp,
    "ORDER_STATUS": handle_order_status,
    "CALL_WAITER": handle_call_waiter,
}


# ─────────────────────────────────────────────────────────────────────────────
# Pipeline
# ─────────────────────────────────────────────────────────────────────────────

async def run_orchestrator(req: ChatRequest) -> ChatResponse:
    trace_id = uuid.uuid4().hex[:12]
    started = time.perf_counter()

    # [1] Input guardrails
    guard = check_input(req.message)
    if not guard.allowed:
        logger.warning(f"[{trace_id}] input blocked: {guard.category} | {redact(guard.text)[:120]}")
        return ChatResponse(message=guard.reply, agentUsed=f"guardrail:{guard.category}", traceId=trace_id,
                            quickReplies=["Show bestsellers", "Veg options"])

    if not menu_tools.MENU_CACHE:
        await menu_tools.load_menu()

    # [2] Context
    cart, cart_total = _parse_cart(req.cartSummary)
    mem = await SessionMemory.get(req.sessionId)
    history = await SessionMemory.get_working_memory(req.sessionId)

    # [3] NLU + resolution
    nlu = resolve_intent(await run_nlu(guard.text, format_history(history)), history)
    prefs = {**(req.preferences or {}), **mem.get("preferences", {}), **nlu.preferences}
    if prefs.get("non_veg") and nlu.preferences.get("non_veg"):
        prefs.pop("veg_only", None)  # explicit ask this turn beats stored preference
    # The guest's explicit language choice (UI picker) beats auto-detection
    lang = normalize_language(req.language) or nlu.language_detected
    ctx = TurnContext(req=req, text=guard.text, trace_id=trace_id, nlu=nlu, cart=cart, cart_total=cart_total,
                      prefs=prefs, mem=mem, history=history, lang=lang, flags=guard.flags)

    sentiment = await monitor_sentiment(req.sessionId, guard.text)

    # [4] Route
    handler = HANDLERS.get(nlu.intent, handle_recommend)
    try:
        response = await handler(ctx)
    except Exception as e:
        logger.exception(f"[{trace_id}] handler {nlu.intent} crashed: {e!r}")
        response = ChatResponse(message="Sorry, something went wrong on my side. You can keep ordering from the menu while I recover.",
                                agentUsed="orchestrator:error", quickReplies=["Show bestsellers"])

    if (sentiment == "frustrated" or mem.get("should_rephrase")) and nlu.intent in ("RECOMMEND", "FALLBACK"):
        response.message = t("frustrated", ctx.lang) + response.message[:1].lower() + response.message[1:]
        if "Call waiter" not in response.quickReplies:
            response.quickReplies = (response.quickReplies + ["Call waiter"])[:4]

    # [4b] Persona: warm, natural wording for template replies (facts verified)
    if response.agentUsed in TEMPLATE_AGENTS and (HUMANIZE_REPLIES or ctx.lang not in TEMPLATE_LANGUAGES):
        try:
            response = await humanize_response(ctx, response)
        except Exception as e:
            logger.info(f"[{trace_id}] humanize skipped: {e!r}")

    # [5] Output guardrails
    response = guard_output(response, prefs, ctx.cart_ids, ctx.flags)
    response.traceId = trace_id

    # [6] Memory
    _spawn(update_context(req.sessionId, nlu.preferences, lang, nlu.entities, guard.text))
    await SessionMemory.append_exchange(req.sessionId, "user", guard.text)
    await SessionMemory.append_exchange(req.sessionId, "assistant", response.message)

    logger.info(f"[{trace_id}] intent={nlu.intent} agent={response.agentUsed} sugg={len(response.suggestions)} "
                f"lang={ctx.lang} {int((time.perf_counter() - started) * 1000)}ms | {redact(guard.text)[:80]}")
    return response
