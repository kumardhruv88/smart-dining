"""
Session memory.

Storage: one Redis hash per session (`session:{id}:mem`, field → JSON value),
so concurrent writers (context agent, sentiment agent, checkout) update
individual fields instead of overwriting each other's read-modify-write blob.

If Redis is not configured or unreachable, an in-process TTL store is used, so
the chat keeps working (memory just isn't shared across replicas/restarts).
"""
import json
import logging
import time
from typing import Any

import redis.asyncio as aioredis

from config import REDIS_URL

logger = logging.getLogger(__name__)

TTL_SECONDS = 4 * 60 * 60
WORKING_MEMORY_MESSAGES = 10

_DEFAULTS = {
    "conversation_summary": "",
    "preferences": {},
    "group_size": 1,
    "language": "english",
}

_redis_client: aioredis.Redis | None = None
_redis_disabled_until = 0.0
_local: dict[str, tuple[float, Any]] = {}


async def get_redis() -> aioredis.Redis | None:
    """Return a healthy Redis client, or None (→ in-memory fallback)."""
    global _redis_client, _redis_disabled_until
    if not REDIS_URL or time.time() < _redis_disabled_until:
        return None
    if _redis_client is None:
        try:
            client = aioredis.from_url(
                REDIS_URL, encoding="utf-8", decode_responses=True,
                socket_timeout=3, socket_connect_timeout=3,
            )
            await client.ping()
            _redis_client = client
            logger.info("Redis connected.")
        except Exception as e:
            logger.error(f"Redis unavailable, using in-memory session store for 60s: {e!r}")
            _redis_disabled_until = time.time() + 60
            return None
    return _redis_client


async def close_redis() -> None:
    global _redis_client
    if _redis_client is not None:
        await _redis_client.aclose()
        _redis_client = None


def _mark_redis_failed(e: Exception) -> None:
    global _redis_client, _redis_disabled_until
    logger.error(f"Redis operation failed, falling back to memory for 60s: {e!r}")
    _redis_client = None
    _redis_disabled_until = time.time() + 60


def _local_get(key: str, default: Any) -> Any:
    entry = _local.get(key)
    if not entry or entry[0] < time.time():
        _local.pop(key, None)
        return default
    return entry[1]


def _local_set(key: str, value: Any) -> None:
    _local[key] = (time.time() + TTL_SECONDS, value)
    if len(_local) > 5000:  # bound memory
        now = time.time()
        for k in [k for k, (exp, _) in _local.items() if exp < now]:
            _local.pop(k, None)


def _mem_key(sid: str) -> str:
    return f"session:{sid}:mem"


def _wm_key(sid: str) -> str:
    return f"session:{sid}:working_memory"


class SessionMemory:
    @staticmethod
    async def get(session_id: str) -> dict:
        r = await get_redis()
        if r is not None:
            try:
                raw = await r.hgetall(_mem_key(session_id))
                data = {k: json.loads(v) for k, v in raw.items()}
                return {**json.loads(json.dumps(_DEFAULTS)), **data}
            except Exception as e:
                _mark_redis_failed(e)
        return {**json.loads(json.dumps(_DEFAULTS)), **_local_get(_mem_key(session_id), {})}

    @staticmethod
    async def update(session_id: str, key: str, value: Any) -> None:
        await SessionMemory.update_many(session_id, {key: value})

    @staticmethod
    async def update_many(session_id: str, values: dict) -> None:
        if not values:
            return
        r = await get_redis()
        if r is not None:
            try:
                key = _mem_key(session_id)
                pipe = r.pipeline()
                pipe.hset(key, mapping={k: json.dumps(v) for k, v in values.items()})
                pipe.expire(key, TTL_SECONDS)
                await pipe.execute()
                return
            except Exception as e:
                _mark_redis_failed(e)
        current = dict(_local_get(_mem_key(session_id), {}))
        current.update(values)
        _local_set(_mem_key(session_id), current)

    @staticmethod
    async def get_working_memory(session_id: str) -> list:
        r = await get_redis()
        if r is not None:
            try:
                return [json.loads(x) for x in await r.lrange(_wm_key(session_id), 0, -1)]
            except Exception as e:
                _mark_redis_failed(e)
        return list(_local_get(_wm_key(session_id), []))

    @staticmethod
    async def append_exchange(session_id: str, role: str, content: str) -> None:
        entry = {"role": role, "content": content[:500]}
        r = await get_redis()
        if r is not None:
            try:
                key = _wm_key(session_id)
                pipe = r.pipeline()
                pipe.rpush(key, json.dumps(entry))
                pipe.ltrim(key, -WORKING_MEMORY_MESSAGES, -1)
                pipe.expire(key, TTL_SECONDS)
                await pipe.execute()
                return
            except Exception as e:
                _mark_redis_failed(e)
        history = list(_local_get(_wm_key(session_id), []))
        history.append(entry)
        _local_set(_wm_key(session_id), history[-WORKING_MEMORY_MESSAGES:])

    @staticmethod
    async def get_preferences(session_id: str) -> dict:
        return (await SessionMemory.get(session_id)).get("preferences", {})

    @staticmethod
    async def update_preferences(session_id: str, new_prefs: dict) -> None:
        if not new_prefs:
            return
        prefs = await SessionMemory.get_preferences(session_id)
        prefs.update(new_prefs)
        await SessionMemory.update(session_id, "preferences", prefs)

    @staticmethod
    async def update_preference(session_id: str, key: str, value: Any) -> None:
        await SessionMemory.update_preferences(session_id, {key: value})


def format_history(working_memory: list, last_n: int = 6) -> str:
    lines = []
    for ex in (working_memory or [])[-last_n:]:
        who = "Guest" if ex.get("role") == "user" else "Zara"
        lines.append(f"{who}: {ex.get('content', '')}")
    return "\n".join(lines)
