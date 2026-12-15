"""
Single place to build LLM clients.

- Timeouts + retries on every call (a hung Groq request must not hang the chat).
- Automatic fallback to a smaller model when the primary is rate-limited/down.
- Returns None when no API key is configured, so agents degrade to
  deterministic responses instead of crashing.
"""
import json
import logging
import re
from typing import Any, Optional

from config import (
    GROQ_API_KEY,
    GROQ_FALLBACK_MODEL,
    GROQ_MODEL,
    LLM_MAX_RETRIES,
    LLM_TIMEOUT_SECONDS,
)

logger = logging.getLogger(__name__)
_warned_no_key = False


def get_llm(temperature: float = 0.5, max_tokens: int = 300, json_mode: bool = False,
            model: Optional[str] = None) -> Optional[Any]:
    global _warned_no_key
    if not GROQ_API_KEY:
        if not _warned_no_key:
            logger.warning("GROQ_API_KEY not set — agents will use deterministic fallbacks.")
            _warned_no_key = True
        return None

    from langchain_groq import ChatGroq

    def build(model: str):
        llm = ChatGroq(
            model=model,
            api_key=GROQ_API_KEY,
            temperature=temperature,
            max_tokens=max_tokens,
            timeout=LLM_TIMEOUT_SECONDS,
            max_retries=LLM_MAX_RETRIES,
        )
        if json_mode:
            llm = llm.bind(response_format={"type": "json_object"})
        return llm

    primary_model = model or GROQ_MODEL
    primary = build(primary_model)
    if GROQ_FALLBACK_MODEL and GROQ_FALLBACK_MODEL != primary_model:
        return primary.with_fallbacks([build(GROQ_FALLBACK_MODEL)])
    return primary


def parse_json_object(raw: str) -> dict:
    """Best-effort extraction of a JSON object from an LLM reply."""
    if not raw:
        return {}
    text = re.sub(r"```(?:json)?", "", raw).strip()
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
