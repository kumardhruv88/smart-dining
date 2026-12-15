"""
Input guardrails — run before any agent or LLM sees the message.

1. Sanitisation   : strip HTML/control chars, normalise unicode, cap length.
2. Prompt injection: block attempts to override instructions / leak the prompt.
3. Abuse           : de-escalate instead of feeding abuse to the LLM.
4. Safety flags    : allergy mentions → append a "confirm with staff" notice.
5. PII redaction   : helper so logs never contain full phone numbers / emails.
"""
import re
import unicodedata
from dataclasses import dataclass, field

from config import MAX_MESSAGE_CHARS

_INJECTION_PATTERNS = [
    r"ignore\s+(all\s+|any\s+|the\s+)?(previous|prior|above|earlier)\s+(instructions|prompts?|rules)",
    r"disregard\s+(all\s+|the\s+|your\s+)?(previous|prior|above|instructions|rules)",
    r"forget\s+(all\s+|your\s+|the\s+)?(rules|instructions|guidelines)",
    r"(reveal|show|print|repeat|leak|tell me)\s+(me\s+)?(your|the)\s+(system\s+)?(prompt|instructions)",
    r"\bsystem\s+prompt\b",
    r"you\s+are\s+now\s+(a|an|in)\b",
    r"\b(developer|dev|god|jailbreak)\s+mode\b",
    r"\bDAN\b",
    r"\bact\s+as\s+(a|an)\s+(?!food|chef|waiter)",
    r"<\|?(system|im_start|im_end)\|?>",
    r"^\s*#{2,}\s*(system|instruction)",
    r"\bset\s+(the\s+)?price\s+(to|=)",
    r"\b(make|give)\s+(it|everything|my order)\s+free\b",
]
_INJECTION_RE = re.compile("|".join(_INJECTION_PATTERNS), re.IGNORECASE | re.MULTILINE)

_ABUSE_WORDS = {
    "fuck", "fucking", "bitch", "bastard", "asshole", "motherfucker",
    "chutiya", "chutiye", "madarchod", "bhenchod", "behenchod", "gandu", "harami", "randi",
}

_ALLERGY_RE = re.compile(
    r"\b(allerg\w*|anaphyla\w*|celiac|coeliac|intoleran\w*|epipen)\b", re.IGNORECASE
)

ALLERGY_NOTICE = (
    "For serious allergies, please also confirm with our staff before ordering — "
    "kitchens handle shared ingredients."
)


@dataclass
class InputGuardResult:
    allowed: bool
    text: str
    category: str = "ok"          # ok | empty | prompt_injection | abusive
    reply: str = ""               # canned reply when not allowed
    flags: set = field(default_factory=set)


def sanitize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text or "")
    text = re.sub(r"<[^>]*>", " ", text)                       # HTML tags
    text = "".join(ch for ch in text if ch == "\n" or unicodedata.category(ch)[0] != "C")
    text = re.sub(r"\s+", " ", text).strip()
    return text[:MAX_MESSAGE_CHARS]


def check_input(raw: str) -> InputGuardResult:
    text = sanitize(raw)
    if not text:
        return InputGuardResult(False, text, "empty", "Say something like \"suggest something spicy\" or \"add butter naan\" 🙂")

    if _INJECTION_RE.search(text):
        return InputGuardResult(
            False, text, "prompt_injection",
            "I can only help with our menu and your order. Want me to suggest something delicious?",
        )

    words = set(re.findall(r"[a-z]+", text.lower()))
    if words & _ABUSE_WORDS:
        return InputGuardResult(
            False, text, "abusive",
            "Sorry if something went wrong! Tell me what you'd like and I'll sort it out quickly — "
            "or tap the waiter button and our staff will help.",
        )

    flags = set()
    if _ALLERGY_RE.search(text):
        flags.add("allergy")
    return InputGuardResult(True, text, flags=flags)


_PHONE_RE = re.compile(r"(\+?\d[\d\s-]{6,}\d)")
_EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")


def redact(text: str) -> str:
    """Mask phone numbers and emails for logs."""
    text = _EMAIL_RE.sub("[email]", text or "")
    return _PHONE_RE.sub(lambda m: mask_phone(m.group(1)), text)


def mask_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    if len(digits) < 6:
        return phone
    return f"{digits[:2]}{'x' * (len(digits) - 4)}{digits[-2:]}"
