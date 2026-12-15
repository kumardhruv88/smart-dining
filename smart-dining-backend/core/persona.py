"""
Zara's voice.

Transactional facts (dish names, quantities, prices, phone, order id) are
produced deterministically. `humanize()` lets the LLM rewrite the *wording*
so replies feel warm and natural, then verifies every required fact is still
present verbatim — otherwise the safe template is used. Blocks such as the
cart summary are swapped out for a placeholder so the LLM can never alter them.
"""
import logging
import random

from config import NLU_MODEL, RESTAURANT_NAME
from core.llm import clean_text, get_llm

logger = logging.getLogger(__name__)

ZARA_PERSONA = f"""You are Zara, the host at {RESTAURANT_NAME}, an Indian restaurant.
Personality: warm, upbeat, genuinely enthusiastic about food, a little playful — like a
friendly regular waiter who remembers you. You speak naturally, never robotic or corporate.
Style rules:
- Short: 1-2 sentences, conversational, contractions welcome.
- Sound human: vary your openings; never start with "Certainly" or "As an AI".
- A light food-lover touch is great ("that one's a crowd favourite", "perfect with a cold drink").
- No emojis, no markdown, no lists unless given.
- Never invent prices, discounts, offers, cooking times or dishes."""

_NATIVE = "Keep dish names, prices (₹), numbers and order codes exactly as given in English/digits."
LANGUAGE_RULES = {
    "english": "Write in friendly, natural English.",
    "hinglish": "Write in natural Hinglish (Hindi in Roman script mixed with English), like a friendly Delhi/Mumbai waiter. No Devanagari.",
    "hindi": f"Write in simple, warm Hindi using Devanagari script. {_NATIVE}",
    "telugu-english": "Write in casual Telugu-English (Telugu words in Roman script mixed with English). Keep it simple.",
    "telugu": f"Write in simple, warm Telugu using Telugu script. {_NATIVE}",
    "tamil": f"Write in simple, warm Tamil using Tamil script. {_NATIVE}",
    "kannada": f"Write in simple, warm Kannada using Kannada script. {_NATIVE}",
    "malayalam": f"Write in simple, warm Malayalam using Malayalam script. {_NATIVE}",
    "bengali": f"Write in simple, warm Bengali using Bengali script. {_NATIVE}",
    "marathi": f"Write in simple, warm Marathi using Devanagari script. {_NATIVE}",
    "gujarati": f"Write in simple, warm Gujarati using Gujarati script. {_NATIVE}",
}
SUPPORTED_LANGUAGES = set(LANGUAGE_RULES)
# Languages whose fixed templates exist; anything else must go through the LLM rewrite.
TEMPLATE_LANGUAGES = {"english", "hinglish", "telugu-english"}

PLACEHOLDER = "[[DETAILS]]"


def language_rule(lang: str) -> str:
    return LANGUAGE_RULES.get(lang, LANGUAGE_RULES["english"])


def normalize_language(value: str | None) -> str | None:
    v = (value or "").strip().lower()
    aliases = {"en": "english", "hi": "hindi", "hing": "hinglish", "te": "telugu", "ta": "tamil", "kn": "kannada",
               "ml": "malayalam", "bn": "bengali", "mr": "marathi", "gu": "gujarati"}
    v = aliases.get(v, v)
    return v if v in SUPPORTED_LANGUAGES else None


async def humanize(template_text: str, lang: str, situation: str, must_include: list[str],
                   guest_message: str = "", block: str = "") -> str:
    """
    template_text : safe fallback wording (may contain PLACEHOLDER where `block` goes)
    situation     : what just happened, for the LLM
    must_include  : strings that must appear verbatim in the rewrite
    block         : verbatim content (e.g. cart summary) substituted for PLACEHOLDER
    """
    def finish(text: str) -> str:
        return text.replace(PLACEHOLDER, block) if block else text

    llm = get_llm(temperature=0.85, max_tokens=160, model=NLU_MODEL)
    if llm is None:
        return finish(template_text)

    from langchain_core.messages import HumanMessage, SystemMessage
    required = list(must_include) + ([PLACEHOLDER] if block else [])
    prompt = (
        f"{ZARA_PERSONA}\n{language_rule(lang)}\n\n"
        f"Situation: {situation}\n"
        f"Guest said: \"{guest_message}\"\n"
        f"Draft reply: \"{template_text}\"\n\n"
        "Rewrite the draft so it sounds warm, natural and personal, like a real person talking. "
        "Keep the same meaning and the same next step. Do not add new facts, dishes, prices or promises.\n"
        f"You MUST keep these exactly as written: {', '.join(repr(r) for r in required) or 'nothing specific'}.\n"
        + (f"Keep {PLACEHOLDER} on its own line; it will be replaced with order details.\n" if block else "")
        + "Return only the reply text."
    )
    try:
        resp = await llm.ainvoke([SystemMessage(content=prompt), HumanMessage(content="Rewrite now.")])
        text = clean_text(str(resp.content)).strip().strip('"')
        if not text or len(text) > 600:
            raise ValueError("empty or too long")
        lowered = text.lower()
        missing = [r for r in required if r.lower() not in lowered]
        if missing:
            raise ValueError(f"dropped facts: {missing}")
        return finish(text)
    except Exception as e:
        logger.info(f"humanize fallback ({situation[:40]}): {e!r}")
        return finish(template_text)


# Friendly deterministic variety for when no LLM is available
FALLBACK_REC = {
    "english": [
        "Ooh, good call! Here are a few I think you'll love:",
        "I've got just the thing. Take a look at these:",
        "Here's what I'd order if I were you:",
    ],
    "hinglish": [
        "Arre waah, badhiya choice! Yeh try karo:",
        "Mere hisaab se yeh aapko pakka pasand aayenge:",
        "Yeh dekho, ekdum mast options hain:",
    ],
    "telugu-english": [
        "Super choice! Ivi try cheyyandi:",
        "Meeku ivi baaga nachutayi anukuntunna:",
    ],
}


def friendly_fallback(lang: str) -> str:
    return random.choice(FALLBACK_REC.get(lang, FALLBACK_REC["english"]))
