"""
Order validation — deterministic by design.

Whether an order is valid is a business rule, not an opinion, so no LLM is
involved (an LLM could say "valid: true" despite real issues).
"""
from config import MAX_QTY_PER_ITEM
from tools.cart_tools import get_cart, normalize_cart_items
from tools.menu_tools import get_item


def calculate_wait_time(cart_items: list) -> int:
    """Kitchen ETA estimate: base 10 min, +10 at peak (12–2 PM, 7–9 PM IST), +3 per distinct dish."""
    from datetime import datetime, timedelta, timezone
    hour = (datetime.now(timezone.utc) + timedelta(hours=5, minutes=30)).hour
    wait = 10 + (10 if (12 <= hour <= 14 or 19 <= hour <= 21) else 0)
    return wait + 3 * len(cart_items)


async def run_order_validation(cart_items: list, session_id: str | None = None) -> dict:
    if session_id:
        live = await get_cart(session_id)
        if live:
            cart_items = live
    items = normalize_cart_items(cart_items)

    issues = []
    if not items:
        issues.append("Your cart is empty.")
    for it in items:
        if it["quantity"] < 1:
            issues.append(f"Invalid quantity for {it['name']}.")
        elif it["quantity"] > MAX_QTY_PER_ITEM:
            issues.append(f"{it['name']}: max {MAX_QTY_PER_ITEM} per order (you have {it['quantity']}).")
        menu_item = get_item(it["itemId"])
        if menu_item is None or not menu_item.isAvailable:
            issues.append(f"{it['name']} is currently unavailable.")

    return {
        "valid": not issues,
        "issues": issues,
        "items": items,
        "estimated_wait_minutes": calculate_wait_time(items) if not issues else 0,
        "message": "Order is valid." if not issues else "Please fix: " + "; ".join(issues),
    }
