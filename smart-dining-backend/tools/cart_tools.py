"""Cart operations against the Next.js API (source of truth for carts)."""
import logging

import httpx

from config import HTTP_TIMEOUT_SECONDS, NEXT_PUBLIC_APP_URL, internal_headers

logger = logging.getLogger(__name__)


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS, headers=internal_headers())


def normalize_cart_items(items: list) -> list[dict]:
    """Accept Next.js nested ({menuItem:{...}}) or flat cart shapes → flat dicts."""
    out = []
    for item in items or []:
        nested = item.get("menuItem") if isinstance(item.get("menuItem"), dict) else {}
        qty = item.get("quantity") or item.get("qty") or 1
        out.append({
            "cartItemId": item.get("id") if nested else item.get("cartItemId"),
            "itemId": str(item.get("menuItemId") or item.get("itemId") or nested.get("id") or ""),
            "name": nested.get("name") or item.get("name") or "Item",
            "price": float(nested.get("price") or item.get("price") or 0),
            "quantity": int(qty),
            "addedBy": item.get("addedBy"),
        })
    return out


async def get_cart(session_id: str) -> list:
    """Raw cart items from Next.js ([] on failure)."""
    try:
        async with _client() as client:
            resp = await client.get(f"{NEXT_PUBLIC_APP_URL}/api/session/{session_id}/cart")
            if resp.status_code == 200:
                data = resp.json()
                if isinstance(data.get("cart"), dict):
                    return data["cart"].get("items", [])
                return data.get("items", [])
            logger.warning(f"get_cart → HTTP {resp.status_code}")
    except Exception as e:
        logger.error(f"Failed to get cart: {e!r}")
    return []


async def add_to_cart(session_id: str, item_id: str, quantity: int = 1, added_by: str = "Zara") -> tuple[bool, str]:
    try:
        async with _client() as client:
            resp = await client.post(
                f"{NEXT_PUBLIC_APP_URL}/api/session/{session_id}/cart",
                json={"menuItemId": item_id, "quantity": quantity, "addedBy": added_by},
            )
            if resp.status_code in (200, 201):
                return True, ""
            try:
                err = resp.json().get("error", "")
            except Exception:
                err = ""
            logger.warning(f"add_to_cart → HTTP {resp.status_code} {err}")
            return False, err or f"HTTP {resp.status_code}"
    except Exception as e:
        logger.error(f"Failed to add to cart: {e!r}")
        return False, "connection"


async def remove_from_cart(session_id: str, cart_item_id: str) -> bool:
    try:
        async with _client() as client:
            resp = await client.delete(f"{NEXT_PUBLIC_APP_URL}/api/session/{session_id}/cart/{cart_item_id}")
            return resp.status_code in (200, 204)
    except Exception as e:
        logger.error(f"Failed to remove from cart: {e!r}")
        return False
