"""
Menu catalogue + retrieval.

Load order (first that works wins):
  1. Next.js  GET {NEXT_PUBLIC_APP_URL}/api/menu   (3 attempts, backoff)
  2. Bundled  data/menu.json                       (always available)

A background task re-syncs from the API every MENU_REFRESH_SECONDS, so the
service recovers by itself when the database/API comes back.

Retrieval: FAISS semantic search when embeddings are ready, keyword scoring
otherwise — search never returns [] just because the vector index is cold.
"""
import asyncio
import difflib
import hashlib
import json
import logging
import re
from pathlib import Path
from typing import Optional

import httpx
from pydantic import BaseModel, field_validator

from config import EMBEDDING_MODEL, HTTP_TIMEOUT_SECONDS, NEXT_PUBLIC_APP_URL

logger = logging.getLogger(__name__)

BUNDLED_MENU = Path(__file__).resolve().parent.parent / "data" / "menu.json"


class MenuItem(BaseModel):
    id: str
    name: str
    description: str = ""
    price: float
    category: str
    tags: list[str] = []
    popularScore: float = 0.0
    isAvailable: bool = True
    imageUrl: str = ""
    complementaryIds: list[str] = []
    allergens: list[str] = []

    @field_validator("tags", "allergens", "complementaryIds", mode="before")
    @classmethod
    def _none_to_list(cls, v):
        return v or []

    @property
    def is_veg(self) -> bool:
        tags = {t.lower() for t in self.tags}
        return "veg" in tags and "non-veg" not in tags


# Mutated in place — other modules import this list object directly.
MENU_CACHE: list[MenuItem] = []
_BY_ID: dict[str, MenuItem] = {}
vector_store = None
_menu_hash = ""
_state = {"source": "none", "embeddings": 0, "last_error": ""}
_embeddings = None


# ─────────────────────────────────────────────────────────────────────────────
# Loading
# ─────────────────────────────────────────────────────────────────────────────

def _parse(items_list: list) -> list[MenuItem]:
    parsed = []
    for raw in items_list:
        try:
            item = dict(raw)
            if "isAvailable" not in item:
                item["isAvailable"] = item.get("available", True)
            parsed.append(MenuItem(**item))
        except Exception as e:
            logger.warning(f"Skipping malformed menu item {raw.get('id', '?')}: {e}")
    return parsed


async def _fetch_from_api() -> list[MenuItem]:
    url = f"{NEXT_PUBLIC_APP_URL}/api/menu"
    last_exc: Exception | None = None
    for attempt in range(3):
        try:
            async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS) as client:
                resp = await client.get(url)
                resp.raise_for_status()
                data = resp.json()
            items = data["items"] if isinstance(data, dict) else data
            parsed = _parse(items)
            if parsed:
                return parsed
            raise ValueError("API returned 0 menu items")
        except Exception as e:
            last_exc = e
            logger.warning(f"Menu API attempt {attempt + 1}/3 failed ({url}): {e!r}")
            await asyncio.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Menu API unavailable: {last_exc!r}")


def _load_bundled() -> list[MenuItem]:
    with open(BUNDLED_MENU, encoding="utf-8") as f:
        data = json.load(f)
    return _parse(data["items"] if isinstance(data, dict) else data)


def _hash(items: list[MenuItem]) -> str:
    blob = "|".join(f"{i.id}:{i.name}:{i.price}:{i.isAvailable}" for i in items)
    return hashlib.sha1(blob.encode()).hexdigest()


def _install(items: list[MenuItem], source: str) -> bool:
    """Swap in a new catalogue. Returns True if the content changed."""
    global _menu_hash
    new_hash = _hash(items)
    changed = new_hash != _menu_hash
    MENU_CACHE.clear()
    MENU_CACHE.extend(items)
    _BY_ID.clear()
    _BY_ID.update({i.id: i for i in items})
    _menu_hash = new_hash
    _state["source"] = source
    logger.info(f"Menu installed: {len(items)} items from {source}")
    return changed


async def load_menu() -> None:
    try:
        items = await _fetch_from_api()
        changed = _install(items, "api")
        _state["last_error"] = ""
    except Exception as e:
        _state["last_error"] = repr(e)
        logger.error(f"Failed to load menu from Next.js API, using bundled menu: {e!r}")
        if not MENU_CACHE:
            changed = _install(_load_bundled(), "bundled")
        else:
            changed = False
    if changed or vector_store is None:
        await rebuild_index()


async def menu_refresh_loop(interval: int) -> None:
    while True:
        await asyncio.sleep(interval)
        try:
            await load_menu()
        except Exception as e:  # never let the loop die
            logger.error(f"Menu refresh failed: {e!r}")


# ─────────────────────────────────────────────────────────────────────────────
# Embeddings / FAISS
# ─────────────────────────────────────────────────────────────────────────────

def _item_text(i: MenuItem) -> str:
    return f"{i.name}. {i.description}. Tags: {', '.join(i.tags)}. Category: {i.category}"


def _build_index_sync(items: list[MenuItem]):
    global _embeddings
    from langchain_community.vectorstores import FAISS
    from langchain_huggingface import HuggingFaceEmbeddings

    if _embeddings is None:
        _embeddings = HuggingFaceEmbeddings(model_name=EMBEDDING_MODEL, model_kwargs={"device": "cpu"})
    return FAISS.from_texts(
        [_item_text(i) for i in items], _embeddings, metadatas=[{"id": i.id} for i in items]
    )


async def rebuild_index() -> None:
    global vector_store
    if not MENU_CACHE:
        return
    try:
        vector_store = await asyncio.to_thread(_build_index_sync, list(MENU_CACHE))
        _state["embeddings"] = vector_store.index.ntotal
        logger.info(f"FAISS index ready: {_state['embeddings']} embeddings")
    except Exception as e:
        _state["last_error"] = f"embeddings: {e!r}"
        logger.error(f"Embedding index build failed — keyword search will be used: {e!r}")


def menu_status() -> dict:
    return {
        "items": len(MENU_CACHE),
        "source": _state["source"],
        "embeddings": _state["embeddings"],
        "vectorStore": "ready" if vector_store is not None else "keyword-fallback",
        "lastError": _state["last_error"],
    }


# ─────────────────────────────────────────────────────────────────────────────
# Lookup & search
# ─────────────────────────────────────────────────────────────────────────────

def get_item(item_id: str) -> Optional[MenuItem]:
    return _BY_ID.get(item_id)


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9 ]", "", s.lower()).strip()


def find_item_by_name(name: str) -> tuple[Optional[MenuItem], float]:
    """Resolve a guest-typed dish name. Returns (item, confidence 0..1)."""
    q = _norm(name or "")
    if not q:
        return None, 0.0
    available = [i for i in MENU_CACHE if i.isAvailable]
    for i in available:
        if _norm(i.name) == q:
            return i, 1.0
    # Substring: prefer the shortest name containing the query ("naan" → "Butter Naan" over "Garlic Naan Basket")
    contains = [i for i in available if q in _norm(i.name)]
    if contains:
        best = min(contains, key=lambda i: (len(i.name), -i.popularScore))
        return best, 0.85 if len(contains) == 1 else 0.75
    names = {_norm(i.name): i for i in available}
    close = difflib.get_close_matches(q, list(names), n=1, cutoff=0.72)
    if close:
        ratio = difflib.SequenceMatcher(None, q, close[0]).ratio()
        return names[close[0]], round(ratio * 0.9, 2)
    return None, 0.0


def name_candidates(name: str, n: int = 3) -> list[MenuItem]:
    q = _norm(name or "")
    names = {_norm(i.name): i for i in MENU_CACHE if i.isAvailable}
    close = difflib.get_close_matches(q, list(names), n=n, cutoff=0.45)
    out = [names[c] for c in close]
    if len(out) < n:
        for item in search_menu(name, {}, k=n):
            if item not in out:
                out.append(item)
    return out[:n]


def _apply_filters(items: list[MenuItem], filters: dict) -> list[MenuItem]:
    out = [i for i in items if i.isAvailable]
    if filters.get("veg"):
        out = [i for i in out if i.is_veg]
    if filters.get("non_veg"):
        out = [i for i in out if "non-veg" in [t.lower() for t in i.tags]]
    if filters.get("spicy"):
        out = [i for i in out if "spicy" in [t.lower() for t in i.tags]] or out
    if filters.get("light"):
        out = [i for i in out if "light" in [t.lower() for t in i.tags]] or out
    for allergen in filters.get("exclude_allergens") or []:
        out = [i for i in out if not any(allergen in a.lower() for a in i.allergens)]
    return out


def _keyword_rank(query: str) -> list[MenuItem]:
    tokens = [t for t in _norm(query).split() if len(t) > 2]
    if not tokens:
        return sorted(MENU_CACHE, key=lambda i: -i.popularScore)
    scored = []
    for i in MENU_CACHE:
        hay = _norm(_item_text(i))
        score = sum(2 if t in _norm(i.name) else 1 for t in tokens if t in hay)
        if score:
            scored.append((score + i.popularScore, i))
    scored.sort(key=lambda x: -x[0])
    return [i for _, i in scored]


def search_menu(query: str, filters: dict | None = None, k: int = 10) -> list[MenuItem]:
    filters = filters or {}
    ranked: list[MenuItem] = []
    if vector_store is not None:
        try:
            docs = vector_store.similarity_search(query, k=max(k * 4, 30))
            ranked = [_BY_ID[d.metadata["id"]] for d in docs if d.metadata.get("id") in _BY_ID]
        except Exception as e:
            logger.error(f"FAISS search failed, using keyword search: {e!r}")
    if not ranked:
        ranked = _keyword_rank(query)
    return _apply_filters(ranked, filters)[:k]


_TIME_CATEGORIES = {
    "breakfast": ["breakfast", "beverage"],
    "lunch": ["main", "bread", "rice"],
    "evening": ["starter", "beverage"],
    "dinner": ["main", "starter", "dessert"],
}


def get_popular_items(time_of_day: str, n: int = 5) -> list[MenuItem]:
    keywords = _TIME_CATEGORIES.get(time_of_day, [])
    pool = [i for i in MENU_CACHE if i.isAvailable and any(k in i.category.lower() for k in keywords)]
    if not pool:
        pool = [i for i in MENU_CACHE if i.isAvailable]
    return sorted(pool, key=lambda x: -x.popularScore)[:n]


def get_complementary(item_id: str) -> list[MenuItem]:
    item = _BY_ID.get(item_id)
    if not item:
        return []
    comps = [_BY_ID[c] for c in item.complementaryIds if c in _BY_ID and _BY_ID[c].isAvailable]
    if comps:
        return comps
    # No curated pairing: suggest by category logic (mains → bread/beverage, starters → beverage).
    cat = item.category.lower()
    if "main" in cat:
        wanted = ["bread", "beverage"]
    elif "starter" in cat:
        wanted = ["beverage", "main"]
    elif "dessert" in cat:
        wanted = ["beverage"]
    else:
        wanted = ["dessert"]
    pool = [i for i in MENU_CACHE if i.isAvailable and i.id != item_id
            and any(w in i.category.lower() for w in wanted)
            and (item.is_veg is False or i.is_veg)]
    return sorted(pool, key=lambda x: -x.popularScore)[:3]
