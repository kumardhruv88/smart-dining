"""
NLU agent — intent, language, preferences, entities.

Two stages:
  1. Deterministic rules (no LLM): phone numbers, OTPs, greetings, checkout
     phrases, waiter/bill/order-status requests. Fast, free and predictable.
  2. LLM classification for everything else, validated against a strict schema
     (unknown intents → FALLBACK, junk entities dropped).
"""
import logging
import re

from config import NLU_MODEL
from core.llm import get_llm, parse_json_object
from models.schemas import NLUResult

logger = logging.getLogger(__name__)

INTENTS = {
    "GREET", "RECOMMEND", "ADD_ITEM", "REMOVE_ITEM", "UPSELL_CHECK", "GROUP_MERGE",
    "CHECKOUT", "COLLECT_PHONE", "VERIFY_OTP", "ORDER_STATUS", "CALL_WAITER",
    "VIEW_CART", "FALLBACK",
}
PREF_KEYS = {
    "dairy_free", "no_onions", "veg_only", "non_veg", "spicy", "light", "filling",
    "skip_dessert", "sweet", "bestseller", "gluten_free", "nuts_free", "no_mushroom",
    "budget", "jain", "peanut_allergy", "diabetic", "keto",
}

NLU_SYSTEM_PROMPT = """You are a multilingual intent classifier for a restaurant ordering assistant.
Guests write in English, Hinglish, Hindi (Devanagari), Telugu, Tamil, Kannada, Bengali, Marathi or mixed
scripts, often with typos. ALWAYS return dish names in English menu spelling (transliterate:
"मसाला नान" -> "masala naan", "పనీర్ టిక్కా" -> "paneer tikka").

INTENTS:
- GREET: hello/hi/namaste with no request
- RECOMMEND: wants suggestions or browsing ("kya hai", "suggest", "kuch dikhao", "best kya hai", "something spicy")
- ADD_ITEM: wants to add a SPECIFIC named dish ("add paneer tikka", "2 butter naan daal do", "mujhe biryani chahiye")
- REMOVE_ITEM: wants to remove dishes from the cart or empty it ("remove naan", "naan hata do", "cart khali karo",
  "सब हटा दो", "pehle wala hatao"). Use this EVEN IF the same message also asks to add a new dish —
  removal happens first, then the new dish is added (put it in add_item_name).
- UPSELL_CHECK: what goes well with X / pairing questions
- GROUP_MERGE: ordering for a group ("we are 4 people", "hum 6 log hai")
- CHECKOUT: wants to place/confirm the order ("order kar do", "place order", "that's all", "bas itna")
- VIEW_CART: wants to see the cart ("what's in my cart", "cart dikhao")
- FALLBACK: anything else

PREFERENCES (booleans): dairy_free, no_onions, veg_only, non_veg, spicy, light, filling, skip_dessert, sweet, bestseller, gluten_free, nuts_free, peanut_allergy, no_mushroom, jain, diabetic, keto
Also "budget": number in rupees if the guest gives a price limit ("under 300" -> 300).
LANGUAGE: english | hinglish | hindi | telugu-english | telugu | tamil | kannada | bengali | marathi

ENTITIES:
- item_name: the dish named (fix obvious typos: "panner tika" -> "paneer tikka")
- quantity: integer if stated ("2 naan" -> 2)
- group_size: integer for GROUP_MERGE
- also_checkout: true if the message names a dish AND asks to place the order ("jeera rice order kar do")
- For REMOVE_ITEM:
  - remove_all: true if the guest wants everything removed / cart emptied ("jo bhi hai hata do", "clear cart", "सब हटाओ")
  - remove_last: true if they mean the previously added item ("pehle wala", "last item", "the previous one")
  - item_name: the specific dish to remove (if one is named)
  - add_item_name / add_quantity: a dish to add AFTER removing ("isko hata ke butter naan daal do")

EXAMPLES:
"kuch meetha chahiye" -> RECOMMEND, {"sweet": true}, hinglish
"spicy chicken kuch hai" -> RECOMMEND, {"spicy": true, "non_veg": true}, hinglish
"veg under 300" -> RECOMMEND, {"veg_only": true, "budget": 300}, english
"2 garlic naan add karo" -> ADD_ITEM, entities {"item_name": "garlic naan", "quantity": 2}
"jeera rice order place kro" -> ADD_ITEM, entities {"item_name": "jeera rice", "also_checkout": true}
"what goes with biryani" -> UPSELL_CHECK, entities {"item_name": "biryani"}
"कार्ट में जो भी है उसे हटाओ और मसाला नान ऐड कर दो" -> REMOVE_ITEM, entities {"remove_all": true, "add_item_name": "masala naan"}
"pehle wala item hata do aur 2 butter naan add karo" -> REMOVE_ITEM, entities {"remove_last": true, "add_item_name": "butter naan", "add_quantity": 2}
"dal makhani hatao" -> REMOVE_ITEM, entities {"item_name": "dal makhani"}
"cart khali kar do" -> REMOVE_ITEM, entities {"remove_all": true}

Return ONLY a JSON object:
{"intent": "...", "preferences": {}, "language_detected": "english", "entities": {}}"""

# ─────────────────────────────────────────────────────────────────────────────
# Deterministic rules
# ─────────────────────────────────────────────────────────────────────────────

_GREETINGS = {"hi", "hii", "hiii", "hello", "helo", "hey", "heyy", "namaste", "namaskar",
              "hola", "yo", "good morning", "good afternoon", "good evening", "kya haal", "hi zara", "hello zara"}
_CHECKOUT_RE = re.compile(
    r"^(ok(ay)?\s*,?\s*)?(please\s+)?(place\s+(the\s+|my\s+)?order|checkout|check out|confirm\s+(the\s+|my\s+)?order|"
    r"order\s+(kar|kr|karo|kro|kardo|krdo|de)\s*(do|dijiye)?|bas\s+itna(\s+hi)?|that'?s\s+all|done|ha+n?\s+kr?\s*do|place\s+it)"
    r"[\s!.]*(please|plz|pls)?[\s!.]*$",
    re.IGNORECASE,
)
_STATUS_RE = re.compile(r"\b(order\s+status|track\s+(my\s+)?order|where\s+is\s+my\s+(order|food)|kitna\s+time|how\s+long|kab\s+aayega|order\s+kaha)\b", re.I)
_WAITER_RE = re.compile(r"\b(call|bulao|bula\s+do|need)\s+(the\s+|a\s+)?(waiter|staff|server|manager)|\bwaiter\b|\bwater\s+(please|chahiye|lao)\b|\bneed\s+(water|napkins|cutlery|spoon)\b", re.I)
_BILL_RE = re.compile(r"\b(bill|check\s+please|split\s+(the\s+)?bill|payment|pay\s+now)\b", re.I)
_CART_RE = re.compile(r"\b(my\s+cart|show\s+cart|view\s+cart|cart\s+(dikhao|me\s+kya|mein\s+kya)|what'?s\s+in\s+(my\s+)?cart)\b", re.I)
_OTP_KEYWORD_RE = re.compile(r"\b(otp|code|pin)\b", re.I)


def normalize_indian_phone(text: str) -> str | None:
    digits = re.sub(r"[\s\-\(\)]", "", text or "")
    m = re.fullmatch(r"(?:\+?91|0)?([6-9]\d{9})", digits)
    return m.group(1) if m else None


def extract_otp(text: str) -> str | None:
    stripped = (text or "").strip()
    if re.fullmatch(r"\d{4,6}", stripped):
        return stripped
    if _OTP_KEYWORD_RE.search(stripped):
        m = re.search(r"(?<!\d)(\d{4,6})(?!\d)", stripped)
        if m:
            return m.group(1)
    return None


_LANGS = {"english", "hinglish", "hindi", "telugu-english", "telugu", "tamil", "kannada", "bengali", "marathi"}
_SCRIPTS = (("telugu", r"[\u0C00-\u0C7F]"), ("tamil", r"[\u0B80-\u0BFF]"), ("kannada", r"[\u0C80-\u0CFF]"),
            ("bengali", r"[\u0980-\u09FF]"), ("hindi", r"[\u0900-\u097F]"))

# Removal words across languages/scripts — a safety net so "remove X and add Y" is never
# mistaken for a recommendation or a plain add.
_REMOVE_RE = re.compile(
    r"\b(remove|delete|clear|empty|hata|hatao|hatado|hata\s*do|nikal|nikalo|nikaal|khali|khaali|teeseyi|teesey)\b"
    r"|हटा|निकाल|खाली|काढ|తీసే|తొలగించ|நீக்க|ತೆಗೆ|সরা|বাদ\s*দ",
    re.I,
)
_ALL_RE = re.compile(r"\b(all|everything|whole|entire|sab|saare|sare|poora|pura|jo\s+bhi)\b|सब|सारे|पूरा|जो\s*भी|అన్నీ|எல்லா|ಎಲ್ಲ|সব|सगळ", re.I)
_LAST_RE = re.compile(r"\b(last|previous|pehle\s*wala|pehle\s*vala|pichla|earlier)\b|पहले\s*वाल|पिछल|आधीच", re.I)
_ADD_RE = re.compile(r"\b(add|daal|dal\s*do|daalo|chahiye|lagao|order)\b|ऐड|जोड़|डाल|चाहिए|ఆడ్|சேர்|ಸೇರಿಸ|যোগ", re.I)


def _enforce_removal(nlu: NLUResult) -> NLUResult:
    text = nlu.raw_text or ""
    if not _REMOVE_RE.search(text) or nlu.intent in {"COLLECT_PHONE", "VERIFY_OTP", "CALL_WAITER", "ORDER_STATUS"}:
        return nlu
    ents = dict(nlu.entities)
    if nlu.intent == "ADD_ITEM" and ents.get("item_name") and _ADD_RE.search(text) and "add_item_name" not in ents:
        # LLM saw only the "add" half: what it found is the dish to add after removing
        ents["add_item_name"] = ents.pop("item_name")
        ents["add_quantity"] = ents.pop("quantity", 1)
    if _ALL_RE.search(text) and not ents.get("item_name"):
        ents["remove_all"] = True
    elif _LAST_RE.search(text) and not ents.get("item_name"):
        ents["remove_last"] = True
    if nlu.intent != "REMOVE_ITEM":
        logger.info(f"NLU: overriding {nlu.intent} -> REMOVE_ITEM (removal words present)")
    nlu.intent = "REMOVE_ITEM"
    nlu.entities = ents
    return nlu


def _detect_language(text: str) -> str:
    for lang, pattern in _SCRIPTS:
        if re.search(pattern, text or ""):
            return lang
    hinglish_markers = {"kya", "hai", "kuch", "chahiye", "karo", "kro", "do", "mujhe", "bhai", "yaar",
                        "accha", "dikhao", "batao", "nahi", "aur", "hum", "log", "wala", "kar"}
    telugu_markers = {"undi", "kavali", "emi", "cheppu", "konchem", "baagundi", "ivvu"}
    words = set(re.findall(r"[a-z]+", text.lower()))
    if words & telugu_markers:
        return "telugu-english"
    if len(words & hinglish_markers) >= 1:
        return "hinglish"
    return "english"


def rule_based_nlu(message: str) -> NLUResult | None:
    text = message.strip()
    lower = text.lower().strip(" !.?")
    lang = _detect_language(text)

    phone = normalize_indian_phone(text)
    if phone:
        return NLUResult(intent="COLLECT_PHONE", preferences={}, language_detected=lang, raw_text=text, entities={"phone": phone})
    otp = extract_otp(text)
    if otp:
        return NLUResult(intent="VERIFY_OTP", preferences={}, language_detected=lang, raw_text=text, entities={"otp": otp})
    if lower in _GREETINGS:
        return NLUResult(intent="GREET", preferences={}, language_detected=lang, raw_text=text, entities={})
    if _CHECKOUT_RE.match(lower):
        return NLUResult(intent="CHECKOUT", preferences={}, language_detected=lang, raw_text=text, entities={})
    if _STATUS_RE.search(text):
        return NLUResult(intent="ORDER_STATUS", preferences={}, language_detected=lang, raw_text=text, entities={})
    if _WAITER_RE.search(text):
        return NLUResult(intent="CALL_WAITER", preferences={}, language_detected=lang, raw_text=text, entities={"reason": "assistance"})
    if _BILL_RE.search(text):
        return NLUResult(intent="CALL_WAITER", preferences={}, language_detected=lang, raw_text=text, entities={"reason": "bill"})
    if _CART_RE.search(text) and not _REMOVE_RE.search(text):
        return NLUResult(intent="VIEW_CART", preferences={}, language_detected=lang, raw_text=text, entities={})
    return None


def _coerce(data: dict, message: str) -> NLUResult:
    intent = str(data.get("intent", "FALLBACK")).upper().strip()
    if intent not in INTENTS or intent in {"COLLECT_PHONE", "VERIFY_OTP"}:
        intent = "FALLBACK"  # phone/OTP only come from deterministic rules
    prefs_raw = data.get("preferences") if isinstance(data.get("preferences"), dict) else {}
    prefs: dict = {}
    for k, v in prefs_raw.items():
        if k == "budget":
            try:
                if v and 50 <= float(v) <= 10000:
                    prefs["budget"] = float(v)
            except (TypeError, ValueError):
                pass
        elif k in PREF_KEYS and v is True:
            prefs[k] = True
    ent_raw = data.get("entities") if isinstance(data.get("entities"), dict) else {}
    entities: dict = {}
    if isinstance(ent_raw.get("item_name"), str) and ent_raw["item_name"].strip():
        entities["item_name"] = ent_raw["item_name"].strip()[:80]
    for key, lo, hi in (("quantity", 1, 20), ("group_size", 2, 30)):
        try:
            val = int(ent_raw.get(key) or 0)
            if lo <= val <= hi:
                entities[key] = val
        except (TypeError, ValueError):
            pass
    if ent_raw.get("also_checkout") is True:
        entities["also_checkout"] = True
    for flag in ("remove_all", "remove_last"):
        if ent_raw.get(flag) is True:
            entities[flag] = True
    if isinstance(ent_raw.get("add_item_name"), str) and ent_raw["add_item_name"].strip():
        entities["add_item_name"] = ent_raw["add_item_name"].strip()[:80]
        try:
            q = int(ent_raw.get("add_quantity") or 1)
            entities["add_quantity"] = q if 1 <= q <= 20 else 1
        except (TypeError, ValueError):
            entities["add_quantity"] = 1
    lang = str(data.get("language_detected", "")).lower()
    if lang not in _LANGS:
        lang = _detect_language(message)
    result = NLUResult(intent=intent, preferences=prefs, language_detected=lang, raw_text=message, entities=entities)
    return _enforce_removal(result)


def _heuristic_nlu(message: str) -> NLUResult:
    """Used when the LLM is unavailable."""
    lower = message.lower()
    m = re.match(r"^\s*(add|order|get me|i want|mujhe)\s+(\d+\s+)?(.+?)(\s+(add|daal|chahiye|karo|kro|do).*)?$", lower)
    if m:
        ents = {"item_name": m.group(3).strip()}
        if m.group(2):
            ents["quantity"] = int(m.group(2))
        return _enforce_removal(NLUResult(intent="ADD_ITEM", preferences={}, language_detected=_detect_language(message),
                                          raw_text=message, entities=ents))
    prefs = {}
    for word, key in (("spicy", "spicy"), ("veg", "veg_only"), ("sweet", "sweet"), ("meetha", "sweet"), ("light", "light")):
        if word in lower:
            prefs[key] = True
    if "non veg" in lower or "non-veg" in lower or "chicken" in lower:
        prefs.pop("veg_only", None)
        prefs["non_veg"] = True
    return _enforce_removal(NLUResult(intent="RECOMMEND", preferences=prefs, language_detected=_detect_language(message),
                                      raw_text=message, entities={}))


async def run_nlu(message: str, history: str = "") -> NLUResult:
    ruled = rule_based_nlu(message)
    if ruled:
        return ruled

    llm = get_llm(temperature=0.0, max_tokens=200, json_mode=True, model=NLU_MODEL)
    if llm is None:
        return _heuristic_nlu(message)

    from langchain_core.messages import HumanMessage, SystemMessage
    prompt = NLU_SYSTEM_PROMPT
    if history:
        prompt += f"\n\nRECENT CONVERSATION (resolve 'this', 'it', 'ise', 'wahi' from here):\n{history}"
    try:
        response = await llm.ainvoke([SystemMessage(content=prompt), HumanMessage(content=message)])
        data = parse_json_object(str(response.content))
        if not data:
            raise ValueError("empty/invalid JSON from NLU")
        return _coerce(data, message)
    except Exception as e:
        logger.error(f"NLU LLM failed, using heuristics: {e!r}")
        return _heuristic_nlu(message)
