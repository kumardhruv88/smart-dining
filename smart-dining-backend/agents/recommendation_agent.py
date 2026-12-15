"""
Recommendation agent — retrieve → filter → (LLM) rank & phrase.

Retrieval and all hard filters (diet, allergens, budget, cart, skipped
categories) happen in code BEFORE the LLM sees anything, so the LLM can only
pick from safe candidates. The output guard re-validates everything afterwards.
If the LLM is unavailable, a deterministic top-3 is returned.
"""
import json
import logging
import random

from core.llm import get_llm, parse_json_object
from models.schemas import ChatResponse, Suggestion
from core.persona import ZARA_PERSONA, friendly_fallback, language_rule
from tools import menu_tools

logger = logging.getLogger(__name__)

REC_SYSTEM_PROMPT = """{persona}

Pick the 3 best dishes for the guest from CANDIDATES and reply as a JSON object:
{{"message": "1-2 short, warm, personal sentences that react to what the guest asked", "suggestions": [{{"itemId": "<id from CANDIDATES>", "reason": "max 6 words, appetising"}}]}}

Rules:
- Use ONLY itemIds from CANDIDATES. Never mention dishes that are not in CANDIDATES.
- Do not state prices, discounts, offers or cooking times.
- Do not ask follow-up questions; just recommend.
- {language_instruction}

Guest preferences: {preferences}
Time of day: {time_of_day}
Weather right now: {weather} (if hot, lean to cooling dishes/drinks; if cold or rainy, warm comfort food)
Already in cart: {cart_names}

CANDIDATES:
{candidates}"""

_LANG = {
    "hinglish": "Reply in Hinglish using Roman script only (no Devanagari), e.g. 'Yeh try karo, ekdum mast hai!'",
    "telugu-english": "Reply in casual Telugu-English (Roman script), keep it simple.",
}


def build_filters(preferences: dict, message: str) -> dict:
    filters: dict = {}
    if preferences.get("veg_only") or preferences.get("veg") or preferences.get("jain"):
        filters["veg"] = True
    elif preferences.get("non_veg"):
        filters["non_veg"] = True
    if preferences.get("spicy"):
        filters["spicy"] = True
    if preferences.get("light"):
        filters["light"] = True
    excl = set()
    if preferences.get("dairy_free"):
        excl.add("dairy")
    if preferences.get("nuts_free") or preferences.get("peanut_allergy"):
        excl.update({"nuts", "peanut"})
    if preferences.get("gluten_free"):
        excl.add("gluten")
    msg = message.lower()
    if any(neg in msg for neg in ("no ", "without", "allerg", "free", "nahi", "avoid")):
        for words, allergen in ((("dairy", "milk", "paneer", "cheese", "doodh"), "dairy"),
                                (("nut", "peanut", "kaju", "badam"), "nuts"),
                                (("gluten", "wheat", "atta"), "gluten")):
            if any(w in msg for w in words):
                excl.add(allergen)
    if excl:
        filters["exclude_allergens"] = sorted(excl)
    return filters


def _query_for(message: str, preferences: dict) -> str:
    extras = []
    if preferences.get("sweet"):
        extras.append("dessert sweet")
    if preferences.get("filling"):
        extras.append("hearty main course")
    if preferences.get("bestseller"):
        extras.append("bestseller popular")
    return " ".join([message, *extras])


def get_candidates(message: str, time_of_day: str, preferences: dict, cart_ids: set, k: int = 12) -> list:
    filters = build_filters(preferences, message)
    msg = message.lower()
    surprise = preferences.get("surprise") or any(p in msg for p in ("surprise", "kuch bhi", "apne hisab", "anything"))
    if surprise:
        pool = menu_tools._apply_filters(list(menu_tools.MENU_CACHE), filters)
        pool = sorted(pool, key=lambda i: -i.popularScore)[:40]
        random.shuffle(pool)
    elif preferences.get("bestseller") and len(msg.split()) <= 4:
        pool = menu_tools._apply_filters(sorted(menu_tools.MENU_CACHE, key=lambda i: -i.popularScore), filters)
    else:
        pool = menu_tools.search_menu(_query_for(message, preferences), filters, k=30)
        if not pool:
            pool = menu_tools._apply_filters(menu_tools.get_popular_items(time_of_day, n=30), filters)

    budget = preferences.get("budget")
    if budget:
        pool = [i for i in pool if i.price <= float(budget)] or pool
    if preferences.get("skip_dessert") or preferences.get("diabetic") or preferences.get("keto"):
        pool = [i for i in pool if "dessert" not in i.category.lower()]
    if preferences.get("keto"):
        pool = [i for i in pool if not any(w in i.category.lower() for w in ("bread", "rice"))] or pool
    if preferences.get("no_mushroom"):
        pool = [i for i in pool if "mushroom" not in i.name.lower()]
    if preferences.get("no_onions") or preferences.get("jain"):
        pool = [i for i in pool if "onion" not in i.name.lower()]
    return [i for i in pool if i.id not in cart_ids][:k]


def _fallback_message(language: str, has_items: bool) -> str:
    if not has_items:
        return ("Hmm, nothing on the menu ticks all of those boxes. Shall I loosen one filter and show you the closest matches?"
                if language != "hinglish" else "Hmm, in sab filters ke saath kuch nahi mila. Thoda relax karke dikhaun?")
    return friendly_fallback(language)


async def run_recommendation(message: str, time_of_day: str, preferences: dict, cart_summary: list,
                             language_detected: str = "english", working_memory: list | None = None,
                             restaurant: str = "Spice Garden") -> ChatResponse:
    cart_ids = {str(c.get("itemId") or c.get("menuItemId")) for c in (cart_summary or [])}
    candidates = get_candidates(message, time_of_day, preferences, cart_ids)
    if not candidates:
        return ChatResponse(message=_fallback_message(language_detected, False), agentUsed="recommendation_agent",
                            quickReplies=["Show bestsellers", "Veg options", "Something spicy"])

    def deterministic() -> ChatResponse:
        top = sorted(candidates[:6], key=lambda i: -i.popularScore)[:3]
        return ChatResponse(
            message=_fallback_message(language_detected, True),
            suggestions=[Suggestion(itemId=i.id, name=i.name, price=i.price, reason=random.choice(["Guest favourite", "Loved by regulars", "Always a hit"]), imageUrl=i.imageUrl) for i in top],
            agentUsed="recommendation_agent",
        )

    llm = get_llm(temperature=0.6, max_tokens=300, json_mode=True)
    if llm is None:
        return deterministic()

    from langchain_core.messages import HumanMessage, SystemMessage
    from tools.weather_tools import get_current_weather
    try:
        weather = await get_current_weather() or "unknown"   # cached 30 min, 3s timeout
    except Exception:
        weather = "unknown"
    cand_json = json.dumps([{"id": i.id, "name": i.name, "category": i.category,
                             "description": i.description[:120], "tags": i.tags} for i in candidates], ensure_ascii=False)
    prompt = REC_SYSTEM_PROMPT.format(
        restaurant=restaurant,
        persona=ZARA_PERSONA,
        language_instruction=language_rule(language_detected) + " Write reasons in the same language; keep dish names as given.",
        preferences=json.dumps({k: v for k, v in preferences.items() if v}),
        time_of_day=time_of_day,
        weather=weather,
        cart_names=", ".join(str(c.get("name")) for c in cart_summary or []) or "nothing yet",
        candidates=cand_json,
    )
    messages = [SystemMessage(content=prompt)]
    for ex in (working_memory or [])[-4:]:
        if ex.get("role") == "user":
            messages.append(HumanMessage(content=ex.get("content", "")))
    messages.append(HumanMessage(content=message))

    try:
        response = await llm.ainvoke(messages)
        data = parse_json_object(str(response.content))
        by_id = {i.id: i for i in candidates}
        suggestions = []
        for s in data.get("suggestions", []) if isinstance(data.get("suggestions"), list) else []:
            item = by_id.get(str(s.get("itemId") or s.get("id") or ""))
            if item:
                suggestions.append(Suggestion(itemId=item.id, name=item.name, price=item.price,
                                              reason=str(s.get("reason", ""))[:60], imageUrl=item.imageUrl))
        if not suggestions:
            return deterministic()
        return ChatResponse(message=str(data.get("message") or _fallback_message(language_detected, True)),
                            suggestions=suggestions[:3], agentUsed="recommendation_agent")
    except Exception as e:
        logger.error(f"Recommendation LLM failed, using deterministic picks: {e!r}")
        return deterministic()
