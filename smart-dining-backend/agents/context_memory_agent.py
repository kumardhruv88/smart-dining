"""Context memory agent — persists durable preferences learned from the conversation."""
import logging

from memory.session_memory import SessionMemory

logger = logging.getLogger(__name__)

_DIET_PHRASES = {
    "veg_only": ("vegetarian", "veg hoon", "veg only", "no meat", "pure veg", "only veg"),
    "dairy_free": ("no dairy", "dairy free", "lactose", "no milk", "doodh nahi", "vegan"),
    "gluten_free": ("no gluten", "gluten free", "wheat free", "celiac"),
    "nuts_free": ("nut allergy", "no nuts", "allergic to nuts", "peanut allergy"),
    "jain": ("jain",),
    "skip_dessert": ("skip dessert", "no dessert", "meetha nahi", "no sweets"),
}
_DISLIKE_MARKERS = ("hate", "don't like", "dont like", "dislike", "nahi chahiye", "avoid", "not a fan", "pasand nahi")
_DISLIKES = {
    "no_mushroom": ("mushroom",),
    "no_onions": ("onion", "pyaaz", "pyaz"),
    "dairy_free": ("dairy", "paneer", "cheese"),
}


def extract_preferences(message: str) -> dict:
    lower = (message or "").lower()
    prefs = {k: True for k, phrases in _DIET_PHRASES.items() if any(p in lower for p in phrases)}
    if any(m in lower for m in _DISLIKE_MARKERS):
        prefs.update({k: True for k, words in _DISLIKES.items() if any(w in lower for w in words)})
        if any(w in lower for w in ("spicy", "teekha", "mirch")):
            prefs["no_spicy"] = True
    return prefs


async def update_context(session_id: str, new_preferences: dict, detected_language: str,
                         entities: dict, message: str = "") -> None:
    try:
        # Only durable constraints are remembered; per-turn moods (spicy, sweet, budget) are not.
        durable = {k: v for k, v in (new_preferences or {}).items()
                   if k in {"veg_only", "dairy_free", "gluten_free", "nuts_free", "jain", "no_onions",
                            "no_mushroom", "skip_dessert", "non_veg", "peanut_allergy", "diabetic", "keto"}}
        durable.update(extract_preferences(message))
        if durable.get("veg_only"):
            durable["non_veg"] = False
        await SessionMemory.update_preferences(session_id, durable)

        fields = {}
        if detected_language:
            fields["language"] = detected_language
        if entities.get("group_size"):
            fields["group_size"] = entities["group_size"]
        await SessionMemory.update_many(session_id, fields)
    except Exception as e:
        logger.error(f"Context update failed for {session_id}: {e!r}")
