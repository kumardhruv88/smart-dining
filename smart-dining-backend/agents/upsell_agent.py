"""
Upsell agent — rule-based, explainable, honest.

Never invents promotions, discounts, cooking times or "chef specials": copy
only states facts we know (curated pairings, popularity, what's missing).
Respects a per-session list of already-offered / declined items.
"""
import logging

from tools.menu_tools import MENU_CACHE, get_complementary, get_item, get_popular_items

logger = logging.getLogger(__name__)


def _ids(cart_items: list) -> set:
    out = set()
    for ci in cart_items or []:
        nested = ci.get("menuItem") if isinstance(ci.get("menuItem"), dict) else {}
        out.add(str(ci.get("itemId") or ci.get("menuItemId") or ci.get("id") or nested.get("id")))
    return out


def _category(ci: dict) -> str:
    item = get_item(str(ci.get("itemId") or ci.get("menuItemId") or ""))
    return (item.category if item else str(ci.get("category") or "")).lower()


def make_suggestion(message: str, item) -> dict:
    return {"message": message, "itemId": item.id, "name": item.name,
            "price": float(item.price), "imageUrl": item.imageUrl or ""}


async def check_upsell_triggers(cart_items: list, cart_total: float, time_of_day: str,
                                last_added_item=None, intent=None, skip_ids: set | None = None) -> dict | None:
    in_cart = _ids(cart_items)
    skip = in_cart | set(skip_ids or ())

    def first_ok(items):
        return next((i for i in items if i.id not in skip and i.isAvailable), None)

    # 1. Curated pairing for the item just added
    if last_added_item:
        item_id = str(last_added_item.get("id") or last_added_item.get("itemId") or "")
        comp = first_ok(get_complementary(item_id))
        if comp:
            name = last_added_item.get("name") or "that"
            return make_suggestion(f"{comp.name} goes really well with {name}. Add one?", comp)

    if not cart_items:
        return None
    cats = [_category(ci) for ci in cart_items]

    # 2. Mains but no bread/rice
    if any("main" in c for c in cats) and not any(("bread" in c or "rice" in c) for c in cats):
        breads = sorted([i for i in MENU_CACHE if "bread" in i.category.lower()], key=lambda x: -x.popularScore)
        pick = first_ok(breads)
        if pick:
            return make_suggestion(f"Your curry needs a partner — {pick.name} is our most-ordered bread.", pick)

    # 3. Food but no drink
    if not any("beverage" in c for c in cats):
        bevs = sorted([i for i in MENU_CACHE if "beverage" in i.category.lower()], key=lambda x: -x.popularScore)
        pick = first_ok(bevs)
        if pick:
            return make_suggestion(f"Something to drink? {pick.name} is a guest favourite.", pick)

    # 4. Dinner with no dessert
    if time_of_day in ("dinner", "evening") and not any("dessert" in c for c in cats):
        desserts = sorted([i for i in MENU_CACHE if "dessert" in i.category.lower()], key=lambda x: -x.popularScore)
        pick = first_ok(desserts)
        if pick:
            return make_suggestion(f"Save room for {pick.name}? It's one of our most-loved desserts.", pick)

    # 5. Pairing question with nothing specific → popular item
    if intent == "UPSELL_CHECK":
        pick = first_ok(get_popular_items(time_of_day))
        if pick:
            return make_suggestion(f"{pick.name} is popular right now and pairs well with most orders.", pick)
    return None
