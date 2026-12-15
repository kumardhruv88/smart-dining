"""
Output guardrails — run on every response before it reaches the guest.

1. Grounding    : every suggestion must map to a real, available menu item.
                  Name, price and image are overwritten from the catalogue, so the
                  LLM can never invent a dish or a price.
2. Diet safety  : suggestions that violate veg-only / allergen preferences are dropped.
3. Dedup & cap  : no duplicates, nothing already in the cart, at most 4 cards.
4. Message      : strip leaked JSON/markdown/system-prompt text, cap length,
                  mask phone numbers, never empty.
5. Notices      : append the allergy notice when the input guard flagged it.
"""
import re

from guardrails.input_guard import ALLERGY_NOTICE, mask_phone
from models.schemas import ChatResponse, Suggestion
from tools import menu_tools

MAX_SUGGESTIONS = 4
MAX_MESSAGE_CHARS = 700

_LEAK_MARKERS = ("STRICT RULES", "You are Zara", "menu_items_json", "Available menu items", "SYSTEM:")
_PHONE_IN_TEXT = re.compile(r"(?<!\d)(\+?91[\s-]?)?([6-9]\d{9})(?!\d)")


def _excluded_allergens(prefs: dict) -> set:
    out = set()
    if prefs.get("dairy_free") or prefs.get("no_dairy"):
        out.add("dairy")
    if prefs.get("nuts_free") or prefs.get("no_nuts") or prefs.get("peanut_allergy"):
        out.update({"nuts", "peanut"})
    if prefs.get("gluten_free") or prefs.get("no_gluten"):
        out.add("gluten")
    if prefs.get("no_mushroom"):
        out.add("mushroom")
    return out


def violates_preferences(item, prefs: dict) -> bool:
    tags = {t.lower() for t in item.tags}
    if (prefs.get("veg_only") or prefs.get("veg")) and ("non-veg" in tags or "veg" not in tags):
        return True
    allergens = {a.lower() for a in item.allergens}
    for excluded in _excluded_allergens(prefs):
        if any(excluded in a for a in allergens):
            return True
    if prefs.get("no_mushroom") and "mushroom" in item.name.lower():
        return True
    return False


def ground_suggestions(raw: list, prefs: dict, cart_ids: set) -> list[Suggestion]:
    grounded: list[Suggestion] = []
    seen: set = set()
    for s in raw or []:
        data = s.model_dump() if hasattr(s, "model_dump") else dict(s or {})
        item = menu_tools.get_item(str(data.get("itemId") or data.get("id") or ""))
        if item is None and data.get("name"):
            item, confidence = menu_tools.find_item_by_name(str(data["name"]))
            if confidence < 0.9:
                item = None
        if item is None or not item.isAvailable:
            continue
        if item.id in seen or item.id in cart_ids or violates_preferences(item, prefs):
            continue
        seen.add(item.id)
        reason = str(data.get("reason") or "Guest favourite").strip()[:80]
        grounded.append(Suggestion(
            itemId=item.id, name=item.name, price=float(item.price),
            reason=reason, imageUrl=item.imageUrl or "",
            veg=item.is_veg, bestseller=item.popularScore >= 0.9,
            description=(item.description or "")[:110],
        ))
        if len(grounded) >= MAX_SUGGESTIONS:
            break
    return grounded


def clean_message(message: str) -> str:
    msg = str(message or "").strip()
    if any(marker.lower() in msg.lower() for marker in _LEAK_MARKERS):
        return "Here's what I'd recommend from our menu:"
    msg = re.sub(r"```[\s\S]*?```", "", msg).strip()
    if msg.startswith("{") and msg.endswith("}"):
        msg = ""
    msg = _PHONE_IN_TEXT.sub(lambda m: mask_phone(m.group(0)), msg)
    if len(msg) > MAX_MESSAGE_CHARS:
        msg = msg[:MAX_MESSAGE_CHARS].rsplit(" ", 1)[0] + "…"
    return msg


def guard_output(response: ChatResponse, prefs: dict, cart_ids: set, flags: set) -> ChatResponse:
    suggestions = ground_suggestions(response.suggestions, prefs, cart_ids)
    message = clean_message(response.message)
    if not message:
        message = "Here are some picks for you:" if suggestions else "How can I help with your order?"
    if "allergy" in flags and ALLERGY_NOTICE not in message:
        message = f"{message}\n\n⚠️ {ALLERGY_NOTICE}"
    return response.model_copy(update={"message": message, "suggestions": suggestions})
