"""
Sentiment monitor.

Heuristics by default (zero latency, zero cost); optional LLM classification
when ENABLE_LLM_SENTIMENT=true. Result drives tone: after repeated
frustration Zara simplifies and offers human help.
"""
import logging
import re

from config import ENABLE_LLM_SENTIMENT
from core.llm import get_llm, parse_json_object
from memory.session_memory import SessionMemory

logger = logging.getLogger(__name__)

_FRUSTRATED = ("not working", "useless", "stupid", "ridiculous", "wrong", "again?", "ugh", "why can't",
               "why cant", "bakwas", "bekar", "kya bakwas", "stop", "don't want", "dont want", "worst", "!!!")
_CONFUSED = ("what?", "huh", "i don't get", "confus", "samajh nahi", "matlab", "how do i", "kaise")
_HAPPY = ("thanks", "thank you", "great", "awesome", "perfect", "love", "nice", "badhiya", "mast", "shukriya")


def quick_sentiment(message: str) -> str:
    lower = message.lower()
    letters = [c for c in message if c.isalpha()]
    if len(letters) > 8 and sum(c.isupper() for c in letters) / len(letters) > 0.6:
        return "frustrated"
    if any(w in lower for w in _FRUSTRATED):
        return "frustrated"
    if any(w in lower for w in _CONFUSED):
        return "confused"
    if any(w in lower for w in _HAPPY):
        return "happy"
    return "neutral"


async def _llm_sentiment(message: str) -> str | None:
    llm = get_llm(temperature=0.0, max_tokens=40, json_mode=True)
    if llm is None:
        return None
    from langchain_core.messages import HumanMessage, SystemMessage
    try:
        resp = await llm.ainvoke([
            SystemMessage(content='Classify restaurant-guest sentiment. Return JSON {"sentiment": "frustrated|confused|happy|neutral"}'),
            HumanMessage(content=message),
        ])
        s = parse_json_object(str(resp.content)).get("sentiment")
        return s if s in {"frustrated", "confused", "happy", "neutral"} else None
    except Exception as e:
        logger.error(f"LLM sentiment failed: {e!r}")
        return None


async def monitor_sentiment(session_id: str, message: str) -> str:
    sentiment = quick_sentiment(message)
    if sentiment == "neutral" and ENABLE_LLM_SENTIMENT and len(re.findall(r"\w+", message)) > 3:
        sentiment = await _llm_sentiment(message) or sentiment

    mem = await SessionMemory.get(session_id)
    neg = mem.get("negative_count", 0) + 1 if sentiment in ("frustrated", "confused") else 0
    await SessionMemory.update_many(session_id, {
        "sentiment": sentiment,
        "negative_count": neg,
        "should_rephrase": neg >= 2 or sentiment == "frustrated",
        "msg_count": mem.get("msg_count", 0) + 1,
    })
    return sentiment
