/**
 * src/lib/food-image.ts
 *
 * Picks a relevant, varied photo for a dish.
 *
 * Most seeded items share one generic placeholder photo, which made the menu
 * look like the same salad repeated. This resolver:
 *   1. keeps any specific image the item already has,
 *   2. otherwise matches dish keywords (biryani, naan, kulfi…) then category,
 *   3. picks deterministically from a pool by hashing the name, so neighbouring
 *      dishes in the same category get different photos (stable across renders).
 *
 * Long-term: upload real dish photos (Supabase Storage / Cloudinary) and store
 * them in MenuItem.imageUrl — this resolver then steps aside automatically.
 */

const u = (id: string, w = 600) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=75`

/** Placeholder URLs that mean "no real photo". */
const GENERIC_IDS = ['1546069901-ba9599a7e63c', 'placehold.co']

const POOLS: Record<string, string[]> = {
  southIndian: ['1630383249896-424e482df921', '1589301760014-d929f3979dbc', '1627308595229-7830a5c18106'],
  biryani: ['1563379091339-03b21ab4a4f8', '1589302168068-964664d93dc0'],
  rice: ['1536304993881-ff6e9eefa2a6', '1633945274405-b6c8069047b0', '1563379091339-03b21ab4a4f8'],
  bread: ['1574071318508-1cdbab80d002', '1610975989137-6e5d8f17e6a2', '1626509653291-18d9a934b9db'],
  chicken: ['1599487405270-81781229f338', '1598515214211-89d3c73ae83b', '1527477396000-e27163b481c2'],
  mutton: ['1545247181-516773cae754', '1603360946369-dc9bb6258143', '1585937421612-70a008356fbe'],
  seafood: ['1519708227418-c8fd9a32b7a2', '1504674900247-0877df9cc836', '1569050467447-ce54b3bbc37d', '1565557623262-b51c2513a641'],
  grill: ['1529543544282-ea669407fca3', '1565557623262-b51c2513a641', '1567188040759-fb8a883dc6d8'],
  paneer: ['1631452180519-c014fe946bc7', '1567188040759-fb8a883dc6d8'],
  dal: ['1546833999-b9f581a1996d', '1574484284002-952d92456975'],
  curry: ['1585937421612-70a008356fbe', '1631452180519-c014fe946bc7', '1574484284002-952d92456975', '1546833999-b9f581a1996d'],
  snack: ['1601050690597-df0568f70950', '1548943487-a2e4e43b4853', '1551754655-cd27e38d2076', '1512621776951-a57141f2eefd'],
  thali: ['1626132647523-66f5bf380027', '1567188040759-fb8a883dc6d8'],
  indianSweet: ['1551024601-bec78aea704b', '1488900128323-21503983a07e'],
  dessert: ['1563805042-7684c019e1cb', '1606313564200-e75d5e30476c', '1551024601-bec78aea704b', '1488900128323-21503983a07e'],
  hotDrink: ['1544145945-f90425340c7e', '1561336313-0bd5e0b27ec8', '1495474472287-4d71bcdd2085'],
  coldDrink: ['1556679343-c7306c1976bc', '1527156231393-7023794f363c', '1461023058943-07fcbe16d735', '1546171753-97d7676e4602', '1622597467836-f3e6dc5a7edd'],
}

const KEYWORDS: [RegExp, keyof typeof POOLS][] = [
  [/dosa|idli|idly|uttapam|vada|upma|appam|pongal/, 'southIndian'],
  [/biryani|pulao/, 'biryani'],
  [/rice|chawal|fried rice/, 'rice'],
  [/naan|roti|paratha|kulcha|bhatura|bread|chapati|puri/, 'bread'],
  [/thali|combo|platter|meal|feast|bhature/, 'thali'],
  [/prawn|fish|crab|shrimp|seafood|squid|lobster/, 'seafood'],
  [/kebab|kabab|tikka|tandoori|seekh|skewer|grill/, 'grill'],
  [/mutton|lamb|goat|rogan|keema|duck|pork/, 'mutton'],
  [/chicken|wings|egg/, 'chicken'],
  [/paneer|makhani|malai/, 'paneer'],
  [/dal|lentil|rajma|chole|chana/, 'dal'],
  [/gulab|jamun|kulfi|kheer|halwa|rasmalai|rasgulla|jalebi|barfi|ladoo/, 'indianSweet'],
  [/cake|brownie|ice cream|mousse|pastry|pudding|truffle|sundae|tart|cheesecake/, 'dessert'],
  [/chai|tea|coffee|latte|espresso|cappuccino/, 'hotDrink'],
  [/lassi|shake|lemonade|juice|soda|mojito|cola|smoothie|cooler|chaas|buttermilk|iced/, 'coldDrink'],
  [/samosa|pakora|chaat|roll|corn|fries|manchurian|noodle|momo|spring|bites|tikki|cutlet/, 'snack'],
  [/curry|masala|korma|vindaloo|chettinad|xacuti|kadai|sabzi|soya|tofu|kofta/, 'curry'],
]

const CATEGORY_POOLS: [RegExp, keyof typeof POOLS][] = [
  [/breakfast/, 'southIndian'],
  [/dessert/, 'dessert'],
  [/beverage.*hot|hot/, 'hotDrink'],
  [/beverage|drink/, 'coldDrink'],
  [/bread|rice/, 'bread'],
  [/non-?veg.*starter|starter.*non-?veg/, 'grill'],
  [/starter/, 'snack'],
  [/non-?veg/, 'mutton'],
  [/main/, 'curry'],
  [/combo/, 'thali'],
]

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

export function isGenericImage(url?: string | null): boolean {
  return !url || !url.startsWith('http') || GENERIC_IDS.some((g) => url.includes(g))
}

export function resolveFoodImage(name: string, category = '', imageUrl?: string | null, width = 600): string {
  if (!isGenericImage(imageUrl)) return imageUrl as string
  const text = name.toLowerCase()
  const cat = category.toLowerCase()
  const poolKey =
    KEYWORDS.find(([re]) => re.test(text))?.[1] ??
    CATEGORY_POOLS.find(([re]) => re.test(cat))?.[1] ??
    'curry'
  const pool = POOLS[poolKey] ?? POOLS.curry!
  return u(pool[hash(name) % pool.length]!, width)
}

/** Last-resort image if a photo URL 404s. */
export const SAFE_FOOD_IMAGE = u('1585937421612-70a008356fbe')
