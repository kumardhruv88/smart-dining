"""Group coordinator — balanced, shareable picks sized for the table."""
import json
import logging
import math

from core.llm import get_llm, parse_json_object
from models.schemas import ChatResponse, Suggestion
from tools import menu_tools

logger = logging.getLogger(__name__)

GROUP_PROMPT = """You are Zara, dining assistant at {restaurant}, helping a group of {group_size}.
From CANDIDATES choose 4 dishes that make a balanced shared meal (starters + mains + bread/rice).
Reply as JSON: {{"message": "1-2 short sentences", "suggestions": [{{"itemId": "<id>", "reason": "max 6 words"}}]}}
Use ONLY ids from CANDIDATES. No prices, offers or invented dishes. {language_instruction}

CANDIDATES:
{candidates}"""


def _balanced_pool(veg_only: bool, mixed: bool, cart_ids: set) -> list:
    groups = (("starter", 4), ("main", 4), ("bread", 2), ("rice", 1), ("dessert", 1))
    pool = []
    for kw, n in groups:
        items = [i for i in menu_tools.MENU_CACHE if i.isAvailable and kw in i.category.lower()
                 and i.id not in cart_ids and (not veg_only or i.is_veg)]
        items.sort(key=lambda x: -x.popularScore)
        if mixed:
            veg = [i for i in items if i.is_veg][: math.ceil(n / 2)]
            nonveg = [i for i in items if not i.is_veg][: n // 2 or 1]
            pool += veg + nonveg
        else:
            pool += items[:n]
    return pool


async def run_group_coordinator(message: str, cart_summary: list, group_size: int,
                                preferences: dict | None = None, language: str = "english",
                                restaurant: str = "Spice Garden") -> ChatResponse:
    preferences = preferences or {}
    cart_ids = {str(c.get("itemId") or c.get("menuItemId")) for c in cart_summary or []}
    msg = message.lower()
    mixed = any(p in msg for p in ("mix", "both", "dono", "veg and non", "veg aur non"))
    veg_only = bool(preferences.get("veg_only")) and not mixed
    pool = _balanced_pool(veg_only, mixed, cart_ids)
    portions = max(1, math.ceil(group_size / 2))
    tip = f"For {group_size} people, I'd plan about {portions} mains and {group_size} breads to share."

    def deterministic() -> ChatResponse:
        picks, seen_cats = [], set()
        for item in pool:
            key = item.category.lower()
            if key not in seen_cats:
                picks.append(item)
                seen_cats.add(key)
            if len(picks) == 4:
                break
        return ChatResponse(
            message=f"Perfect for a group of {group_size}! {tip}",
            suggestions=[Suggestion(itemId=i.id, name=i.name, price=i.price, reason="Great for sharing", imageUrl=i.imageUrl) for i in picks],
            agentUsed="group_coordinator_agent",
        )

    llm = get_llm(temperature=0.6, max_tokens=300, json_mode=True)
    if llm is None or not pool:
        return deterministic()

    from langchain_core.messages import HumanMessage, SystemMessage
    prompt = GROUP_PROMPT.format(
        restaurant=restaurant, group_size=group_size,
        language_instruction="Reply in Hinglish (Roman script)." if language == "hinglish" else "Reply in English.",
        candidates=json.dumps([{"id": i.id, "name": i.name, "category": i.category, "veg": i.is_veg} for i in pool]),
    )
    try:
        resp = await llm.ainvoke([SystemMessage(content=prompt), HumanMessage(content=message)])
        data = parse_json_object(str(resp.content))
        by_id = {i.id: i for i in pool}
        suggestions = [
            Suggestion(itemId=it.id, name=it.name, price=it.price, reason=str(s.get("reason", ""))[:60], imageUrl=it.imageUrl)
            for s in data.get("suggestions", []) if isinstance(s, dict)
            for it in [by_id.get(str(s.get("itemId")))] if it
        ]
        if not suggestions:
            return deterministic()
        return ChatResponse(message=f"{data.get('message', '').strip()} {tip}".strip(),
                            suggestions=suggestions[:4], agentUsed="group_coordinator_agent")
    except Exception as e:
        logger.error(f"Group coordinator LLM failed: {e!r}")
        return deterministic()
