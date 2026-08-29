/**
 * prisma/seed.ts
 *
 * Seeds the database with 30 menu items spread across 9 categories.
 * Run via: npm run db:seed
 */

import { PrismaClient, Prisma } from "@prisma/client";

const prisma = new PrismaClient();

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Returns a random float in [min, max] rounded to 2 decimal places */
function rnd(min: number, max: number): number {
  return Math.round((Math.random() * (max - min) + min) * 100) / 100;
}

const MENU_IMAGES: Record<string, string> = {
  "Masala Dosa": "https://images.unsplash.com/photo-1627308595229-7830a5c18106?w=600&q=80",
  "Idli Sambar": "https://images.unsplash.com/photo-1589301760014-d929f39ce9b1?w=600&q=80",
  "Poha": "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600&q=80",
  "Aloo Paratha": "https://images.unsplash.com/photo-1626509653291-18d9a934b9db?w=600&q=80",
  "Chole Bhature": "https://images.unsplash.com/photo-1626132647523-66f5bf380027?w=600&q=80",
  "Paneer Tikka": "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600&q=80",
  "Hara Bhara Kabab": "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=600&q=80",
  "Veg Spring Roll": "https://images.unsplash.com/photo-1548943487-a2e4e43b4853?w=600&q=80",
  "Crispy Corn": "https://images.unsplash.com/photo-1551754655-cd27e38d2076?w=600&q=80",
  "Chilli Chicken Bites": "https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?w=600&q=80",
  "Tandoori Fish Tikka": "https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=600&q=80",
  "Prawn Pepper Fry": "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=600&q=80",
  "Chicken Wings": "https://images.unsplash.com/photo-1527477396000-e27163b481c2?w=600&q=80",
  "Butter Paneer": "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=600&q=80",
  "Dal Makhani": "https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=600&q=80",
  "Palak Tofu": "https://images.unsplash.com/photo-1574484284002-952d92456975?w=600&q=80",
  "Veg Biryani": "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=600&q=80",
  "Chicken Biryani": "https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=600&q=80",
  "Mutton Rogan Josh": "https://images.unsplash.com/photo-1545247181-516773cae754?w=600&q=80",
  "Prawn Masala": "https://images.unsplash.com/photo-1569050467447-ce54b3bbc37d?w=600&q=80",
  "Fish Curry": "https://images.unsplash.com/photo-1626509653291-18d9a934b9db?w=600&q=80",
  "Masala Naan": "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600&q=80",
  "Garlic Naan": "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=600&q=80",
  "Jeera Rice": "https://images.unsplash.com/photo-1536304993881-ff6e9eefa2a6?w=600&q=80",
  "Gulab Jamun": "https://images.unsplash.com/photo-1627308595229-7830a5c18106?w=600&q=80",
  "Mango Kulfi": "https://images.unsplash.com/photo-1488900128323-21503983a07e?w=600&q=80",
  "Chocolate Lava Cake": "https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=600&q=80",
  "Masala Chai": "https://images.unsplash.com/photo-1561336313-0bd5e0b27ec8?w=600&q=80",
  "Filter Coffee": "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600&q=80",
  "Green Tea": "https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=600&q=80",
  "Mango Lassi": "https://images.unsplash.com/photo-1527156231393-7023794f363c?w=600&q=80",
  "Mint Lemonade": "https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=600&q=80",
  "Cold Coffee": "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=600&q=80",
  "Combo A — Classic Meal": "https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600&q=80",
  "Combo B — Feast for Two": "https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=600&q=80",
}

function imgUrl(name: string): string {
  return MENU_IMAGES[name] ?? `https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&q=80`
}

// ─────────────────────────────────────────────────────────────────────────────
// Menu item definitions (IDs are stable UUIDs so complementaryIds can ref them)
// ─────────────────────────────────────────────────────────────────────────────

type RawItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  description: string;
  tags: string[];
  allergens: string[];
  complementaryIds: string[];
  popularScore: number;
};

const ITEMS: RawItem[] = [
  // ─── Breakfast (5) ────────────────────────────────────────────────────────
  {
    id: "bf-001",
    name: "Masala Dosa",
    category: "Breakfast",
    price: 159,
    description: "Crispy rice crepe filled with spiced potato masala, served with sambar and chutney.",
    tags: ["veg", "breakfast", "bestseller", "dairy-free"],
    allergens: ["mustard"],
    complementaryIds: ["bf-002", "bev-hot-002"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "bf-002",
    name: "Idli Sambar",
    category: "Breakfast",
    price: 119,
    description: "Steamed rice cakes served with hot lentil sambar and coconut chutney.",
    tags: ["veg", "breakfast", "light", "healthy"],
    allergens: ["mustard"],
    complementaryIds: ["bf-001", "bev-hot-002"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "bf-003",
    name: "Poha",
    category: "Breakfast",
    price: 99,
    description: "Flattened rice tossed with onions, peanuts, curry leaves, and turmeric.",
    tags: ["veg", "breakfast", "light", "dairy-free"],
    allergens: ["peanuts"],
    complementaryIds: ["bev-hot-001"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "bf-004",
    name: "Aloo Paratha",
    category: "Breakfast",
    price: 139,
    description: "Whole wheat flatbread stuffed with spiced mashed potatoes, served with yogurt and pickle.",
    tags: ["veg", "breakfast", "filling"],
    allergens: ["gluten", "dairy"],
    complementaryIds: ["bev-hot-001", "bev-cold-001"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "bf-005",
    name: "Chole Bhature",
    category: "Breakfast",
    price: 199,
    description: "Spicy chickpea curry served with fluffy, deep-fried leavened bread.",
    tags: ["veg", "breakfast", "filling", "bestseller"],
    allergens: ["gluten", "dairy"],
    complementaryIds: ["bev-cold-001"],
    popularScore: rnd(0.4, 0.99),
  },

  // ─── Veg Starters (4) ────────────────────────────────────────────────────
  {
    id: "vs-001",
    name: "Paneer Tikka",
    category: "Veg Starters",
    price: 299,
    description:
      "Smoky cottage cheese cubes marinated in yoghurt & spices, grilled in a tandoor.",
    tags: ["veg", "spicy", "bestseller", "chef-special"],
    allergens: ["dairy"],
    complementaryIds: ["vs-002", "br-001", "bev-cold-001"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "vs-002",
    name: "Hara Bhara Kabab",
    category: "Veg Starters",
    price: 249,
    description:
      "Crispy spinach & pea patties with herbs, served with mint chutney.",
    tags: ["veg", "light", "quick-serve", "dairy-free"],
    allergens: ["gluten"],
    complementaryIds: ["vs-001", "bev-hot-003", "br-003"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "vs-003",
    name: "Veg Spring Roll",
    category: "Veg Starters",
    price: 219,
    description:
      "Golden crispy rolls stuffed with stir-fried vegetables & noodles.",
    tags: ["veg", "light", "quick-serve", "shareable"],
    allergens: ["gluten", "soy"],
    complementaryIds: ["vs-004", "bev-cold-002", "bev-hot-001"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "vs-004",
    name: "Crispy Corn",
    category: "Veg Starters",
    price: 199,
    description:
      "Fried sweet corn tossed with chilli, lemon, pepper & coriander.",
    tags: ["veg", "spicy", "quick-serve", "dairy-free"],
    allergens: [],
    complementaryIds: ["vs-003", "bev-cold-003", "bev-hot-002"],
    popularScore: rnd(0.4, 0.99),
  },

  // ─── Non-Veg Starters (4) ─────────────────────────────────────────────────
  {
    id: "nvs-001",
    name: "Chilli Chicken Bites",
    category: "Non-Veg Starters",
    price: 349,
    description:
      "Juicy chicken pieces tossed in Indo-Chinese chilli sauce, spring onions & peppers.",
    tags: ["non-veg", "spicy", "bestseller", "shareable"],
    allergens: ["soy", "eggs"],
    complementaryIds: ["nvs-002", "bev-cold-001", "br-002"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "nvs-002",
    name: "Tandoori Fish Tikka",
    category: "Non-Veg Starters",
    price: 399,
    description:
      "Tender fish marinated in tandoori masala, grilled to perfection with charred lemon.",
    tags: ["non-veg", "spicy", "chef-special", "quick-serve"],
    allergens: [],
    complementaryIds: ["nvs-001", "br-001", "bev-cold-002"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "nvs-003",
    name: "Prawn Pepper Fry",
    category: "Non-Veg Starters",
    price: 449,
    description:
      "Succulent prawns sautéed with freshly ground black pepper, curry leaves & shallots.",
    tags: ["non-veg", "spicy", "bestseller", "dairy-free"],
    allergens: ["shellfish"],
    complementaryIds: ["nvm-003", "br-003", "bev-cold-003"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "nvs-004",
    name: "Chicken Wings",
    category: "Non-Veg Starters",
    price: 329,
    description:
      "Sticky glazed wings marinated in honey, chilli & garlic, baked & finished on grill.",
    tags: ["non-veg", "spicy", "shareable", "bestseller"],
    allergens: ["gluten", "soy"],
    complementaryIds: ["nvs-001", "bev-cold-001", "bev-cold-003"],
    popularScore: rnd(0.4, 0.99),
  },

  // ─── Mains Veg (4) ────────────────────────────────────────────────────────
  {
    id: "mv-001",
    name: "Butter Paneer",
    category: "Mains Veg",
    price: 359,
    description:
      "Rich & creamy tomato-based curry with soft paneer cubes, kissed with butter & cream.",
    tags: ["veg", "bestseller", "filling", "chef-special"],
    allergens: ["dairy"],
    complementaryIds: ["br-001", "br-002", "br-003"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "mv-002",
    name: "Dal Makhani",
    category: "Mains Veg",
    price: 319,
    description:
      "Slow-cooked black lentils & kidney beans simmered overnight in butter & cream.",
    tags: ["veg", "filling", "chef-special", "bestseller"],
    allergens: ["dairy"],
    complementaryIds: ["br-001", "br-002", "mv-004"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "mv-003",
    name: "Palak Tofu",
    category: "Mains Veg",
    price: 339,
    description:
      "Silken tofu in velvety spinach & spice gravy, a protein-rich vegan delight.",
    tags: ["veg", "dairy-free", "light", "chef-special"],
    allergens: ["soy"],
    complementaryIds: ["mv-004", "br-003", "bev-hot-003"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "mv-004",
    name: "Veg Biryani",
    category: "Mains Veg",
    price: 299,
    description:
      "Fragrant basmati rice layered with seasonal vegetables, saffron & whole spices.",
    tags: ["veg", "filling", "bestseller", "shareable"],
    allergens: ["dairy", "nuts"],
    complementaryIds: ["mv-001", "mv-002", "bev-cold-001"],
    popularScore: rnd(0.4, 0.99),
  },

  // ─── Mains Non-Veg (4) ────────────────────────────────────────────────────
  {
    id: "nvm-001",
    name: "Chicken Biryani",
    category: "Mains Non-Veg",
    price: 379,
    description:
      "Hyderabadi-style dum biryani with tender chicken, caramelised onions & saffron.",
    tags: ["non-veg", "filling", "bestseller", "chef-special"],
    allergens: ["dairy", "nuts"],
    complementaryIds: ["nvm-002", "bev-cold-001", "des-001"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "nvm-002",
    name: "Mutton Rogan Josh",
    category: "Mains Non-Veg",
    price: 499,
    description:
      "Kashmiri slow-braised mutton in aromatic Rogan Josh spices with a rich red gravy.",
    tags: ["non-veg", "spicy", "filling", "chef-special"],
    allergens: ["dairy"],
    complementaryIds: ["br-001", "br-002", "bev-cold-002"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "nvm-003",
    name: "Prawn Masala",
    category: "Mains Non-Veg",
    price: 549,
    description:
      "Coastal-style prawns in a robust coconut & tomato masala, served with lemon.",
    tags: ["non-veg", "spicy", "bestseller", "dairy-free"],
    allergens: ["shellfish"],
    complementaryIds: ["br-003", "nvm-004", "bev-cold-003"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "nvm-004",
    name: "Fish Curry",
    category: "Mains Non-Veg",
    price: 449,
    description:
      "Kerala-style fish curry in tangy raw-mango coconut gravy with mustard tempering.",
    tags: ["non-veg", "spicy", "dairy-free", "chef-special"],
    allergens: [],
    complementaryIds: ["br-003", "nvm-003", "bev-hot-002"],
    popularScore: rnd(0.4, 0.99),
  },

  // ─── Breads & Rice (3) ────────────────────────────────────────────────────
  {
    id: "br-001",
    name: "Masala Naan",
    category: "Breads & Rice",
    price: 89,
    description:
      "Leavened flatbread stuffed with spiced onion filling, baked in tandoor.",
    tags: ["veg", "filling", "quick-serve", "bestseller"],
    allergens: ["gluten", "dairy"],
    complementaryIds: ["mv-001", "mv-002", "nvm-002"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "br-002",
    name: "Garlic Naan",
    category: "Breads & Rice",
    price: 79,
    description:
      "Soft fluffy naan topped with roasted garlic butter & fresh coriander.",
    tags: ["veg", "quick-serve", "bestseller"],
    allergens: ["gluten", "dairy"],
    complementaryIds: ["mv-001", "nvm-001", "nvm-002"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "br-003",
    name: "Jeera Rice",
    category: "Breads & Rice",
    price: 149,
    description:
      "Fragrant basmati rice tempered with cumin seeds, ghee & a hint of whole spices.",
    tags: ["veg", "light", "quick-serve", "dairy-free"],
    allergens: [],
    complementaryIds: ["mv-002", "nvm-003", "nvm-004"],
    popularScore: rnd(0.4, 0.99),
  },

  // ─── Desserts (3) ─────────────────────────────────────────────────────────
  {
    id: "des-001",
    name: "Gulab Jamun",
    category: "Desserts",
    price: 149,
    description:
      "Warm milk-solid dumplings soaked in rose-scented sugar syrup, served with rabri.",
    tags: ["veg", "bestseller", "filling"],
    allergens: ["dairy", "gluten"],
    complementaryIds: ["des-002", "bev-hot-001", "bev-hot-002"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "des-002",
    name: "Mango Kulfi",
    category: "Desserts",
    price: 169,
    description:
      "Creamy traditional Indian ice cream with real Alphonso mango pulp & pistachios.",
    tags: ["veg", "bestseller", "chef-special"],
    allergens: ["dairy", "nuts"],
    complementaryIds: ["des-001", "des-003", "bev-cold-001"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "des-003",
    name: "Chocolate Lava Cake",
    category: "Desserts",
    price: 249,
    description:
      "Warm chocolate cake with a molten centre, served with a scoop of vanilla ice cream.",
    tags: ["veg", "bestseller", "chef-special"],
    allergens: ["dairy", "eggs", "gluten"],
    complementaryIds: ["des-001", "des-002", "bev-hot-002"],
    popularScore: rnd(0.4, 0.99),
  },

  // ─── Beverages Hot (3) ────────────────────────────────────────────────────
  {
    id: "bev-hot-001",
    name: "Masala Chai",
    category: "Beverages Hot",
    price: 79,
    description:
      "Robust black tea brewed with ginger, cardamom, cinnamon & cloves, rich & warming.",
    tags: ["veg", "light", "quick-serve", "bestseller"],
    allergens: ["dairy"],
    complementaryIds: ["vs-001", "vs-002", "des-001"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "bev-hot-002",
    name: "Filter Coffee",
    category: "Beverages Hot",
    price: 89,
    description:
      "South Indian drip-brewed coffee with frothy steamed milk, served in a dabara set.",
    tags: ["veg", "light", "quick-serve", "bestseller"],
    allergens: ["dairy"],
    complementaryIds: ["vs-003", "des-003", "des-002"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "bev-hot-003",
    name: "Green Tea",
    category: "Beverages Hot",
    price: 99,
    description:
      "Premium Japanese sencha green tea, lightly steeped and served with lemon wedge.",
    tags: ["veg", "light", "dairy-free", "quick-serve"],
    allergens: [],
    complementaryIds: ["vs-002", "mv-003", "bev-cold-002"],
    popularScore: rnd(0.4, 0.99),
  },

  // ─── Beverages Cold (3) ───────────────────────────────────────────────────
  {
    id: "bev-cold-001",
    name: "Mango Lassi",
    category: "Beverages Cold",
    price: 149,
    description:
      "Thick chilled yoghurt drink blended with sweet Alphonso mango pulp & cardamom.",
    tags: ["veg", "bestseller", "filling", "quick-serve"],
    allergens: ["dairy"],
    complementaryIds: ["nvm-001", "mv-004", "des-002"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "bev-cold-002",
    name: "Mint Lemonade",
    category: "Beverages Cold",
    price: 119,
    description:
      "Freshly squeezed lemon with crushed mint, rock salt, and sparkling water.",
    tags: ["veg", "light", "dairy-free", "quick-serve"],
    allergens: [],
    complementaryIds: ["nvs-002", "mv-003", "vs-004"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "bev-cold-003",
    name: "Cold Coffee",
    category: "Beverages Cold",
    price: 169,
    description:
      "Chilled espresso blended with ice cream and milk, topped with whipped cream.",
    tags: ["veg", "bestseller", "filling"],
    allergens: ["dairy"],
    complementaryIds: ["des-003", "des-001", "vs-004"],
    popularScore: rnd(0.4, 0.99),
  },

  // ─── Combos & Deals (2) ───────────────────────────────────────────────────
  {
    id: "combo-001",
    name: "Combo A — Classic Meal",
    category: "Combos & Deals",
    price: 649,
    description:
      "1 starter + 1 main + 1 bread + 1 drink. Mix & match from our menu. Best value!",
    tags: ["veg", "filling", "bestseller", "shareable"],
    allergens: ["gluten", "dairy"],
    complementaryIds: ["des-001", "des-002", "bev-cold-001"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "combo-002",
    name: "Combo B — Feast for Two",
    category: "Combos & Deals",
    price: 1199,
    description:
      "2 starters + 2 mains + 2 drinks. Perfect for sharing. Save up to 20%!",
    tags: ["non-veg", "filling", "shareable", "bestseller"],
    allergens: ["gluten", "dairy", "soy"],
    complementaryIds: ["des-003", "des-002", "bev-cold-003"],
    popularScore: rnd(0.4, 0.99),
  },
  {
    id: "new-1",
    name: "Crispy Soya Chaap Tempura",
    category: "Veg Starters",
    price: 541,
    description:
      "Delicious Crispy Soya Chaap Tempura prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.75
  },
  {
    id: "new-2",
    name: "Peri Peri Mushroom Manchurian",
    category: "Veg Starters",
    price: 288,
    description:
      "Delicious Peri Peri Mushroom Manchurian prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.56
  },
  {
    id: "new-3",
    name: "Tandoori Water Chestnut Manchurian",
    category: "Veg Starters",
    price: 573,
    description:
      "Delicious Tandoori Water Chestnut Manchurian prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.86
  },
  {
    id: "new-4",
    name: "Chilli Mushroom Tempura",
    category: "Veg Starters",
    price: 422,
    description:
      "Delicious Chilli Mushroom Tempura prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.57
  },
  {
    id: "new-5",
    name: "Szechuan Zucchini Rolls",
    category: "Veg Starters",
    price: 454,
    description:
      "Delicious Szechuan Zucchini Rolls prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.74
  },
  {
    id: "new-6",
    name: "Smoked Water Chestnut Fry",
    category: "Veg Starters",
    price: 824,
    description:
      "Delicious Smoked Water Chestnut Fry prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.49
  },
  {
    id: "new-7",
    name: "Zesty Paneer Fry",
    category: "Veg Starters",
    price: 700,
    description:
      "Delicious Zesty Paneer Fry prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.6
  },
  {
    id: "new-8",
    name: "Smoked Broccoli Tempura",
    category: "Veg Starters",
    price: 705,
    description:
      "Delicious Smoked Broccoli Tempura prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.95
  },
  {
    id: "new-9",
    name: "Chilli Lotus Stem Skewer",
    category: "Veg Starters",
    price: 342,
    description:
      "Delicious Chilli Lotus Stem Skewer prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.54
  },
  {
    id: "new-10",
    name: "Szechuan Potato Tempura",
    category: "Veg Starters",
    price: 541,
    description:
      "Delicious Szechuan Potato Tempura prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.86
  },
  {
    id: "new-11",
    name: "Szechuan Broccoli Skewer",
    category: "Veg Starters",
    price: 193,
    description:
      "Delicious Szechuan Broccoli Skewer prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.68
  },
  {
    id: "new-12",
    name: "Honey Lotus Stem Skewer",
    category: "Veg Starters",
    price: 539,
    description:
      "Delicious Honey Lotus Stem Skewer prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.79
  },
  {
    id: "new-13",
    name: "Honey Lotus Stem Bites",
    category: "Veg Starters",
    price: 816,
    description:
      "Delicious Honey Lotus Stem Bites prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.69
  },
  {
    id: "new-14",
    name: "Garlic Baby Corn Rolls",
    category: "Veg Starters",
    price: 186,
    description:
      "Delicious Garlic Baby Corn Rolls prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.97
  },
  {
    id: "new-15",
    name: "Smoked Zucchini Skewer",
    category: "Veg Starters",
    price: 488,
    description:
      "Delicious Smoked Zucchini Skewer prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.92
  },
  {
    id: "new-16",
    name: "Szechuan Tofu Tempura",
    category: "Veg Starters",
    price: 599,
    description:
      "Delicious Szechuan Tofu Tempura prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.94
  },
  {
    id: "new-17",
    name: "Smoked Zucchini Poppers",
    category: "Veg Starters",
    price: 164,
    description:
      "Delicious Smoked Zucchini Poppers prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.64
  },
  {
    id: "new-18",
    name: "Szechuan Water Chestnut Manchurian",
    category: "Veg Starters",
    price: 819,
    description:
      "Delicious Szechuan Water Chestnut Manchurian prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.44
  },
  {
    id: "new-19",
    name: "Zesty Soya Chaap Tikka",
    category: "Veg Starters",
    price: 420,
    description:
      "Delicious Zesty Soya Chaap Tikka prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.81
  },
  {
    id: "new-20",
    name: "Garlic Tofu Skewer",
    category: "Veg Starters",
    price: 814,
    description:
      "Delicious Garlic Tofu Skewer prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.59
  },
  {
    id: "new-21",
    name: "Crispy Baby Corn Manchurian",
    category: "Veg Starters",
    price: 839,
    description:
      "Delicious Crispy Baby Corn Manchurian prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.62
  },
  {
    id: "new-22",
    name: "Honey Baby Corn Tempura",
    category: "Veg Starters",
    price: 473,
    description:
      "Delicious Honey Baby Corn Tempura prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.92
  },
  {
    id: "new-23",
    name: "Crispy Broccoli Manchurian",
    category: "Veg Starters",
    price: 648,
    description:
      "Delicious Crispy Broccoli Manchurian prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.42
  },
  {
    id: "new-24",
    name: "Szechuan Water Chestnut Kabab",
    category: "Veg Starters",
    price: 219,
    description:
      "Delicious Szechuan Water Chestnut Kabab prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.8
  },
  {
    id: "new-25",
    name: "Szechuan Potato Rolls",
    category: "Veg Starters",
    price: 443,
    description:
      "Delicious Szechuan Potato Rolls prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.84
  },
  {
    id: "new-26",
    name: "Smoked Paneer Cigars",
    category: "Veg Starters",
    price: 593,
    description:
      "Delicious Smoked Paneer Cigars prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.85
  },
  {
    id: "new-27",
    name: "Honey Broccoli Bites",
    category: "Veg Starters",
    price: 869,
    description:
      "Delicious Honey Broccoli Bites prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.66
  },
  {
    id: "new-28",
    name: "Cheesy Paneer Rolls",
    category: "Veg Starters",
    price: 859,
    description:
      "Delicious Cheesy Paneer Rolls prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.42
  },
  {
    id: "new-29",
    name: "Honey Potato Poppers",
    category: "Veg Starters",
    price: 481,
    description:
      "Delicious Honey Potato Poppers prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.57
  },
  {
    id: "new-30",
    name: "Honey Mushroom Manchurian",
    category: "Veg Starters",
    price: 532,
    description:
      "Delicious Honey Mushroom Manchurian prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.54
  },
  {
    id: "new-31",
    name: "Garlic Lotus Stem Poppers",
    category: "Veg Starters",
    price: 570,
    description:
      "Delicious Garlic Lotus Stem Poppers prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.87
  },
  {
    id: "new-32",
    name: "Zesty Baby Corn Cigars",
    category: "Veg Starters",
    price: 323,
    description:
      "Delicious Zesty Baby Corn Cigars prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.76
  },
  {
    id: "new-33",
    name: "Cheesy Paneer Fry",
    category: "Veg Starters",
    price: 540,
    description:
      "Delicious Cheesy Paneer Fry prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.54
  },
  {
    id: "new-34",
    name: "Spicy Baby Corn Bites",
    category: "Veg Starters",
    price: 746,
    description:
      "Delicious Spicy Baby Corn Bites prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.67
  },
  {
    id: "new-35",
    name: "Chilli Baby Corn Poppers",
    category: "Veg Starters",
    price: 409,
    description:
      "Delicious Chilli Baby Corn Poppers prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.79
  },
  {
    id: "new-36",
    name: "Spicy Prawn Bites",
    category: "Non-Veg Starters",
    price: 218,
    description:
      "Delicious Spicy Prawn Bites prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.72
  },
  {
    id: "new-37",
    name: "Peri Peri Squid Skewer",
    category: "Non-Veg Starters",
    price: 668,
    description:
      "Delicious Peri Peri Squid Skewer prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.63
  },
  {
    id: "new-38",
    name: "Smoked Duck Lollipops",
    category: "Non-Veg Starters",
    price: 630,
    description:
      "Delicious Smoked Duck Lollipops prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.63
  },
  {
    id: "new-39",
    name: "Szechuan Duck Wings",
    category: "Non-Veg Starters",
    price: 531,
    description:
      "Delicious Szechuan Duck Wings prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.41
  },
  {
    id: "new-40",
    name: "Smoked Chicken Kabab",
    category: "Non-Veg Starters",
    price: 218,
    description:
      "Delicious Smoked Chicken Kabab prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.83
  },
  {
    id: "new-41",
    name: "Smoked Fish Lollipops",
    category: "Non-Veg Starters",
    price: 792,
    description:
      "Delicious Smoked Fish Lollipops prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.74
  },
  {
    id: "new-42",
    name: "Crispy Mutton Kabab",
    category: "Non-Veg Starters",
    price: 489,
    description:
      "Delicious Crispy Mutton Kabab prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.61
  },
  {
    id: "new-43",
    name: "Chilli Mutton Kabab",
    category: "Non-Veg Starters",
    price: 495,
    description:
      "Delicious Chilli Mutton Kabab prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.5
  },
  {
    id: "new-44",
    name: "Crispy Squid Bites",
    category: "Non-Veg Starters",
    price: 850,
    description:
      "Delicious Crispy Squid Bites prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.81
  },
  {
    id: "new-45",
    name: "Chilli Prawn Strips",
    category: "Non-Veg Starters",
    price: 795,
    description:
      "Delicious Chilli Prawn Strips prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.48
  },
  {
    id: "new-46",
    name: "Peri Peri Squid Lollipops",
    category: "Non-Veg Starters",
    price: 882,
    description:
      "Delicious Peri Peri Squid Lollipops prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.67
  },
  {
    id: "new-47",
    name: "Zesty Mutton Skewer",
    category: "Non-Veg Starters",
    price: 449,
    description:
      "Delicious Zesty Mutton Skewer prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.87
  },
  {
    id: "new-48",
    name: "Chilli Duck Tempura",
    category: "Non-Veg Starters",
    price: 191,
    description:
      "Delicious Chilli Duck Tempura prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.58
  },
  {
    id: "new-49",
    name: "Szechuan Chicken Skewer",
    category: "Non-Veg Starters",
    price: 556,
    description:
      "Delicious Szechuan Chicken Skewer prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.72
  },
  {
    id: "new-50",
    name: "Tandoori Duck Skewer",
    category: "Non-Veg Starters",
    price: 408,
    description:
      "Delicious Tandoori Duck Skewer prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.78
  },
  {
    id: "new-51",
    name: "Tandoori Crab Wings",
    category: "Non-Veg Starters",
    price: 441,
    description:
      "Delicious Tandoori Crab Wings prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.86
  },
  {
    id: "new-52",
    name: "Zesty Duck Fry",
    category: "Non-Veg Starters",
    price: 820,
    description:
      "Delicious Zesty Duck Fry prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.47
  },
  {
    id: "new-53",
    name: "Spicy Crab Tempura",
    category: "Non-Veg Starters",
    price: 525,
    description:
      "Delicious Spicy Crab Tempura prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.64
  },
  {
    id: "new-54",
    name: "Honey Lamb Tikka",
    category: "Non-Veg Starters",
    price: 599,
    description:
      "Delicious Honey Lamb Tikka prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.63
  },
  {
    id: "new-55",
    name: "Garlic Fish Wings",
    category: "Non-Veg Starters",
    price: 340,
    description:
      "Delicious Garlic Fish Wings prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.69
  },
  {
    id: "new-56",
    name: "Szechuan Chicken Bites",
    category: "Non-Veg Starters",
    price: 680,
    description:
      "Delicious Szechuan Chicken Bites prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.45
  },
  {
    id: "new-57",
    name: "Szechuan Fish Bites",
    category: "Non-Veg Starters",
    price: 583,
    description:
      "Delicious Szechuan Fish Bites prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.76
  },
  {
    id: "new-58",
    name: "Zesty Lamb Strips",
    category: "Non-Veg Starters",
    price: 333,
    description:
      "Delicious Zesty Lamb Strips prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.59
  },
  {
    id: "new-59",
    name: "Szechuan Crab Strips",
    category: "Non-Veg Starters",
    price: 230,
    description:
      "Delicious Szechuan Crab Strips prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.57
  },
  {
    id: "new-60",
    name: "Chilli Fish Skewer",
    category: "Non-Veg Starters",
    price: 605,
    description:
      "Delicious Chilli Fish Skewer prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.65
  },
  {
    id: "new-61",
    name: "Spicy Lamb Fry",
    category: "Non-Veg Starters",
    price: 855,
    description:
      "Delicious Spicy Lamb Fry prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.66
  },
  {
    id: "new-62",
    name: "Spicy Mutton Tikka",
    category: "Non-Veg Starters",
    price: 893,
    description:
      "Delicious Spicy Mutton Tikka prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.61
  },
  {
    id: "new-63",
    name: "Chilli Lamb Kabab",
    category: "Non-Veg Starters",
    price: 594,
    description:
      "Delicious Chilli Lamb Kabab prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.98
  },
  {
    id: "new-64",
    name: "Zesty Prawn Strips",
    category: "Non-Veg Starters",
    price: 207,
    description:
      "Delicious Zesty Prawn Strips prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.78
  },
  {
    id: "new-65",
    name: "Smoked Duck Fry",
    category: "Non-Veg Starters",
    price: 521,
    description:
      "Delicious Smoked Duck Fry prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.84
  },
  {
    id: "new-66",
    name: "Szechuan Crab Kabab",
    category: "Non-Veg Starters",
    price: 312,
    description:
      "Delicious Szechuan Crab Kabab prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.48
  },
  {
    id: "new-67",
    name: "Crispy Chicken Lollipops",
    category: "Non-Veg Starters",
    price: 771,
    description:
      "Delicious Crispy Chicken Lollipops prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.66
  },
  {
    id: "new-68",
    name: "Crispy Fish Tikka",
    category: "Non-Veg Starters",
    price: 278,
    description:
      "Delicious Crispy Fish Tikka prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.86
  },
  {
    id: "new-69",
    name: "Chilli Prawn Skewer",
    category: "Non-Veg Starters",
    price: 524,
    description:
      "Delicious Chilli Prawn Skewer prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.96
  },
  {
    id: "new-70",
    name: "Chilli Crab Kabab",
    category: "Non-Veg Starters",
    price: 182,
    description:
      "Delicious Chilli Crab Kabab prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.8
  },
  {
    id: "new-71",
    name: "Makhani Mushroom Do Pyaza",
    category: "Veg Mains",
    price: 517,
    description:
      "Delicious Makhani Mushroom Do Pyaza prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.46
  },
  {
    id: "new-72",
    name: "Roasted Baingan Curry",
    category: "Veg Mains",
    price: 238,
    description:
      "Delicious Roasted Baingan Curry prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.66
  },
  {
    id: "new-73",
    name: "Rich Dal Bhuna",
    category: "Veg Mains",
    price: 717,
    description:
      "Delicious Rich Dal Bhuna prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.46
  },
  {
    id: "new-74",
    name: "Authentic Soya Lababdar",
    category: "Veg Mains",
    price: 240,
    description:
      "Delicious Authentic Soya Lababdar prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.45
  },
  {
    id: "new-75",
    name: "Creamy Bhindi Curry",
    category: "Veg Mains",
    price: 761,
    description:
      "Delicious Creamy Bhindi Curry prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.91
  },
  {
    id: "new-76",
    name: "Rich Paneer Masala",
    category: "Veg Mains",
    price: 161,
    description:
      "Delicious Rich Paneer Masala prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.63
  },
  {
    id: "new-77",
    name: "Roasted Paneer Rogan",
    category: "Veg Mains",
    price: 235,
    description:
      "Delicious Roasted Paneer Rogan prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.73
  },
  {
    id: "new-78",
    name: "Kadai Mixed Veg Saag",
    category: "Veg Mains",
    price: 397,
    description:
      "Delicious Kadai Mixed Veg Saag prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.5
  },
  {
    id: "new-79",
    name: "Roasted Aloo Lababdar",
    category: "Veg Mains",
    price: 538,
    description:
      "Delicious Roasted Aloo Lababdar prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.56
  },
  {
    id: "new-80",
    name: "Kadai Soya Rogan",
    category: "Veg Mains",
    price: 423,
    description:
      "Delicious Kadai Soya Rogan prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.44
  },
  {
    id: "new-81",
    name: "Authentic Aloo Rogan",
    category: "Veg Mains",
    price: 594,
    description:
      "Delicious Authentic Aloo Rogan prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.58
  },
  {
    id: "new-82",
    name: "Creamy Bhindi Bhuna",
    category: "Veg Mains",
    price: 227,
    description:
      "Delicious Creamy Bhindi Bhuna prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.96
  },
  {
    id: "new-83",
    name: "Creamy Bhindi Lababdar",
    category: "Veg Mains",
    price: 887,
    description:
      "Delicious Creamy Bhindi Lababdar prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.75
  },
  {
    id: "new-84",
    name: "Kadai Mixed Veg Tarkari",
    category: "Veg Mains",
    price: 349,
    description:
      "Delicious Kadai Mixed Veg Tarkari prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.48
  },
  {
    id: "new-85",
    name: "Makhani Soya Saag",
    category: "Veg Mains",
    price: 155,
    description:
      "Delicious Makhani Soya Saag prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.6
  },
  {
    id: "new-86",
    name: "Homestyle Dal Curry",
    category: "Veg Mains",
    price: 784,
    description:
      "Delicious Homestyle Dal Curry prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.91
  },
  {
    id: "new-87",
    name: "Spicy Mixed Veg Lababdar",
    category: "Veg Mains",
    price: 599,
    description:
      "Delicious Spicy Mixed Veg Lababdar prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.88
  },
  {
    id: "new-88",
    name: "Spicy Dal Do Pyaza",
    category: "Veg Mains",
    price: 815,
    description:
      "Delicious Spicy Dal Do Pyaza prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.48
  },
  {
    id: "new-89",
    name: "Smoked Gobi Bhuna",
    category: "Veg Mains",
    price: 477,
    description:
      "Delicious Smoked Gobi Bhuna prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.81
  },
  {
    id: "new-90",
    name: "Creamy Soya Masala",
    category: "Veg Mains",
    price: 639,
    description:
      "Delicious Creamy Soya Masala prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.97
  },
  {
    id: "new-91",
    name: "Rich Kofta Do Pyaza",
    category: "Veg Mains",
    price: 475,
    description:
      "Delicious Rich Kofta Do Pyaza prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.81
  },
  {
    id: "new-92",
    name: "Homestyle Bhindi Do Pyaza",
    category: "Veg Mains",
    price: 651,
    description:
      "Delicious Homestyle Bhindi Do Pyaza prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.86
  },
  {
    id: "new-93",
    name: "Homestyle Dal Lababdar",
    category: "Veg Mains",
    price: 482,
    description:
      "Delicious Homestyle Dal Lababdar prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.88
  },
  {
    id: "new-94",
    name: "Spicy Aloo Bhuna",
    category: "Veg Mains",
    price: 551,
    description:
      "Delicious Spicy Aloo Bhuna prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.95
  },
  {
    id: "new-95",
    name: "Authentic Paneer Tarkari",
    category: "Veg Mains",
    price: 353,
    description:
      "Delicious Authentic Paneer Tarkari prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.72
  },
  {
    id: "new-96",
    name: "Smoked Dal Curry",
    category: "Veg Mains",
    price: 847,
    description:
      "Delicious Smoked Dal Curry prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.42
  },
  {
    id: "new-97",
    name: "Homestyle Baingan Lababdar",
    category: "Veg Mains",
    price: 893,
    description:
      "Delicious Homestyle Baingan Lababdar prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.82
  },
  {
    id: "new-98",
    name: "Smoked Gobi Rogan",
    category: "Veg Mains",
    price: 597,
    description:
      "Delicious Smoked Gobi Rogan prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.89
  },
  {
    id: "new-99",
    name: "Roasted Soya Masala",
    category: "Veg Mains",
    price: 219,
    description:
      "Delicious Roasted Soya Masala prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.87
  },
  {
    id: "new-100",
    name: "Makhani Paneer Masala",
    category: "Veg Mains",
    price: 567,
    description:
      "Delicious Makhani Paneer Masala prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.48
  },
  {
    id: "new-101",
    name: "Roasted Bhindi Gravy",
    category: "Veg Mains",
    price: 459,
    description:
      "Delicious Roasted Bhindi Gravy prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.79
  },
  {
    id: "new-102",
    name: "Homestyle Soya Saag",
    category: "Veg Mains",
    price: 881,
    description:
      "Delicious Homestyle Soya Saag prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.62
  },
  {
    id: "new-103",
    name: "Authentic Bhindi Lababdar",
    category: "Veg Mains",
    price: 608,
    description:
      "Delicious Authentic Bhindi Lababdar prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.68
  },
  {
    id: "new-104",
    name: "Dhaba Style Paneer Rogan",
    category: "Veg Mains",
    price: 559,
    description:
      "Delicious Dhaba Style Paneer Rogan prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.94
  },
  {
    id: "new-105",
    name: "Rich Mixed Veg Masala",
    category: "Veg Mains",
    price: 857,
    description:
      "Delicious Rich Mixed Veg Masala prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.42
  },
  {
    id: "new-106",
    name: "Kadai Duck Saag",
    category: "Non-Veg Mains",
    price: 536,
    description:
      "Delicious Kadai Duck Saag prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.81
  },
  {
    id: "new-107",
    name: "Dhaba Style Duck Saag",
    category: "Non-Veg Mains",
    price: 279,
    description:
      "Delicious Dhaba Style Duck Saag prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.4
  },
  {
    id: "new-108",
    name: "Creamy Keema Masala",
    category: "Non-Veg Mains",
    price: 867,
    description:
      "Delicious Creamy Keema Masala prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.63
  },
  {
    id: "new-109",
    name: "Dhaba Style Mutton Masala",
    category: "Non-Veg Mains",
    price: 730,
    description:
      "Delicious Dhaba Style Mutton Masala prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.76
  },
  {
    id: "new-110",
    name: "Spicy Duck Saag",
    category: "Non-Veg Mains",
    price: 775,
    description:
      "Delicious Spicy Duck Saag prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.73
  },
  {
    id: "new-111",
    name: "Roasted Duck Saag",
    category: "Non-Veg Mains",
    price: 657,
    description:
      "Delicious Roasted Duck Saag prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.84
  },
  {
    id: "new-112",
    name: "Spicy Mutton Rogan Josh",
    category: "Non-Veg Mains",
    price: 392,
    description:
      "Delicious Spicy Mutton Rogan Josh prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.59
  },
  {
    id: "new-113",
    name: "Dhaba Style Seafood Vindaloo",
    category: "Non-Veg Mains",
    price: 800,
    description:
      "Delicious Dhaba Style Seafood Vindaloo prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.45
  },
  {
    id: "new-114",
    name: "Creamy Mutton Saag",
    category: "Non-Veg Mains",
    price: 874,
    description:
      "Delicious Creamy Mutton Saag prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.83
  },
  {
    id: "new-115",
    name: "Rich Keema Bhuna",
    category: "Non-Veg Mains",
    price: 492,
    description:
      "Delicious Rich Keema Bhuna prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.56
  },
  {
    id: "new-116",
    name: "Roasted Seafood Xacuti",
    category: "Non-Veg Mains",
    price: 404,
    description:
      "Delicious Roasted Seafood Xacuti prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.61
  },
  {
    id: "new-117",
    name: "Kadai Prawn Curry",
    category: "Non-Veg Mains",
    price: 259,
    description:
      "Delicious Kadai Prawn Curry prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.43
  },
  {
    id: "new-118",
    name: "Spicy Duck Vindaloo",
    category: "Non-Veg Mains",
    price: 597,
    description:
      "Delicious Spicy Duck Vindaloo prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.97
  },
  {
    id: "new-119",
    name: "Creamy Chicken Chettinad",
    category: "Non-Veg Mains",
    price: 572,
    description:
      "Delicious Creamy Chicken Chettinad prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.62
  },
  {
    id: "new-120",
    name: "Creamy Chicken Gravy",
    category: "Non-Veg Mains",
    price: 708,
    description:
      "Delicious Creamy Chicken Gravy prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.89
  },
  {
    id: "new-121",
    name: "Smoked Fish Xacuti",
    category: "Non-Veg Mains",
    price: 740,
    description:
      "Delicious Smoked Fish Xacuti prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.81
  },
  {
    id: "new-122",
    name: "Creamy Duck Saag",
    category: "Non-Veg Mains",
    price: 315,
    description:
      "Delicious Creamy Duck Saag prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.87
  },
  {
    id: "new-123",
    name: "Makhani Chicken Saag",
    category: "Non-Veg Mains",
    price: 183,
    description:
      "Delicious Makhani Chicken Saag prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.59
  },
  {
    id: "new-124",
    name: "Creamy Seafood Rogan Josh",
    category: "Non-Veg Mains",
    price: 256,
    description:
      "Delicious Creamy Seafood Rogan Josh prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["dairy", "shellfish"],
    complementaryIds: [],
    popularScore: 0.5
  },
  {
    id: "new-125",
    name: "Creamy Keema Korma",
    category: "Non-Veg Mains",
    price: 533,
    description:
      "Delicious Creamy Keema Korma prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.44
  },
  {
    id: "new-126",
    name: "Homestyle Chicken Chettinad",
    category: "Non-Veg Mains",
    price: 244,
    description:
      "Delicious Homestyle Chicken Chettinad prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.98
  },
  {
    id: "new-127",
    name: "Rich Egg Chettinad",
    category: "Non-Veg Mains",
    price: 643,
    description:
      "Delicious Rich Egg Chettinad prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.65
  },
  {
    id: "new-128",
    name: "Spicy Lamb Masala",
    category: "Non-Veg Mains",
    price: 818,
    description:
      "Delicious Spicy Lamb Masala prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.92
  },
  {
    id: "new-129",
    name: "Homestyle Seafood Rogan Josh",
    category: "Non-Veg Mains",
    price: 309,
    description:
      "Delicious Homestyle Seafood Rogan Josh prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.6
  },
  {
    id: "new-130",
    name: "Dhaba Style Fish Gravy",
    category: "Non-Veg Mains",
    price: 343,
    description:
      "Delicious Dhaba Style Fish Gravy prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.73
  },
  {
    id: "new-131",
    name: "Homestyle Chicken Gravy",
    category: "Non-Veg Mains",
    price: 896,
    description:
      "Delicious Homestyle Chicken Gravy prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.79
  },
  {
    id: "new-132",
    name: "Homestyle Seafood Chettinad",
    category: "Non-Veg Mains",
    price: 453,
    description:
      "Delicious Homestyle Seafood Chettinad prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.43
  },
  {
    id: "new-133",
    name: "Authentic Fish Bhuna",
    category: "Non-Veg Mains",
    price: 734,
    description:
      "Delicious Authentic Fish Bhuna prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.69
  },
  {
    id: "new-134",
    name: "Homestyle Chicken Saag",
    category: "Non-Veg Mains",
    price: 204,
    description:
      "Delicious Homestyle Chicken Saag prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.65
  },
  {
    id: "new-135",
    name: "Smoked Prawn Vindaloo",
    category: "Non-Veg Mains",
    price: 450,
    description:
      "Delicious Smoked Prawn Vindaloo prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["shellfish"],
    complementaryIds: [],
    popularScore: 0.77
  },
  {
    id: "new-136",
    name: "Smoked Lamb Bhuna",
    category: "Non-Veg Mains",
    price: 640,
    description:
      "Delicious Smoked Lamb Bhuna prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.42
  },
  {
    id: "new-137",
    name: "Spicy Lamb Xacuti",
    category: "Non-Veg Mains",
    price: 323,
    description:
      "Delicious Spicy Lamb Xacuti prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.98
  },
  {
    id: "new-138",
    name: "Creamy Egg Vindaloo",
    category: "Non-Veg Mains",
    price: 633,
    description:
      "Delicious Creamy Egg Vindaloo prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.58
  },
  {
    id: "new-139",
    name: "Roasted Chicken Curry",
    category: "Non-Veg Mains",
    price: 556,
    description:
      "Delicious Roasted Chicken Curry prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.93
  },
  {
    id: "new-140",
    name: "Smoked Lamb Chettinad",
    category: "Non-Veg Mains",
    price: 420,
    description:
      "Delicious Smoked Lamb Chettinad prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.72
  },
  {
    id: "new-141",
    name: "Butter Paratha Platter",
    category: "Breads/Rice",
    price: 539,
    description:
      "Delicious Butter Paratha Platter prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.96
  },
  {
    id: "new-142",
    name: "Mint Steamed Rice Special",
    category: "Breads/Rice",
    price: 544,
    description:
      "Delicious Mint Steamed Rice Special prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.83
  },
  {
    id: "new-143",
    name: "Saffron Risotto Deluxe",
    category: "Breads/Rice",
    price: 174,
    description:
      "Delicious Saffron Risotto Deluxe prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.89
  },
  {
    id: "new-144",
    name: "Garlic Risotto Basket",
    category: "Breads/Rice",
    price: 532,
    description:
      "Delicious Garlic Risotto Basket prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.7
  },
  {
    id: "new-145",
    name: "Truffle Pulao Combo",
    category: "Breads/Rice",
    price: 647,
    description:
      "Delicious Truffle Pulao Combo prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.93
  },
  {
    id: "new-146",
    name: "Plain Fried Rice Classic",
    category: "Breads/Rice",
    price: 346,
    description:
      "Delicious Plain Fried Rice Classic prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.45
  },
  {
    id: "new-147",
    name: "Mint Naan Basket",
    category: "Breads/Rice",
    price: 247,
    description:
      "Delicious Mint Naan Basket prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.96
  },
  {
    id: "new-148",
    name: "Spicy Pulao Bowl",
    category: "Breads/Rice",
    price: 699,
    description:
      "Delicious Spicy Pulao Bowl prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.77
  },
  {
    id: "new-149",
    name: "Plain Pulao Deluxe",
    category: "Breads/Rice",
    price: 364,
    description:
      "Delicious Plain Pulao Deluxe prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.86
  },
  {
    id: "new-150",
    name: "Saffron Pulao Classic",
    category: "Breads/Rice",
    price: 850,
    description:
      "Delicious Saffron Pulao Classic prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.46
  },
  {
    id: "new-151",
    name: "Truffle Paratha Bowl",
    category: "Breads/Rice",
    price: 699,
    description:
      "Delicious Truffle Paratha Bowl prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.92
  },
  {
    id: "new-152",
    name: "Saffron Risotto Special",
    category: "Breads/Rice",
    price: 594,
    description:
      "Delicious Saffron Risotto Special prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.95
  },
  {
    id: "new-153",
    name: "Cheese Kulcha Bowl",
    category: "Breads/Rice",
    price: 851,
    description:
      "Delicious Cheese Kulcha Bowl prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.67
  },
  {
    id: "new-154",
    name: "Saffron Noodles Classic",
    category: "Breads/Rice",
    price: 488,
    description:
      "Delicious Saffron Noodles Classic prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.44
  },
  {
    id: "new-155",
    name: "Jeera Pulao Platter",
    category: "Breads/Rice",
    price: 331,
    description:
      "Delicious Jeera Pulao Platter prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.73
  },
  {
    id: "new-156",
    name: "Butter Steamed Rice with Herbs",
    category: "Breads/Rice",
    price: 737,
    description:
      "Delicious Butter Steamed Rice with Herbs prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.94
  },
  {
    id: "new-157",
    name: "Cheese Steamed Rice Platter",
    category: "Breads/Rice",
    price: 566,
    description:
      "Delicious Cheese Steamed Rice Platter prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.77
  },
  {
    id: "new-158",
    name: "Butter Steamed Rice Bowl",
    category: "Breads/Rice",
    price: 592,
    description:
      "Delicious Butter Steamed Rice Bowl prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.63
  },
  {
    id: "new-159",
    name: "Truffle Biryani",
    category: "Breads/Rice",
    price: 270,
    description:
      "Delicious Truffle Biryani prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.78
  },
  {
    id: "new-160",
    name: "Butter Kulcha Special",
    category: "Breads/Rice",
    price: 782,
    description:
      "Delicious Butter Kulcha Special prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.84
  },
  {
    id: "new-161",
    name: "Spicy Noodles Combo",
    category: "Breads/Rice",
    price: 195,
    description:
      "Delicious Spicy Noodles Combo prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.44
  },
  {
    id: "new-162",
    name: "Jeera Kulcha Classic",
    category: "Breads/Rice",
    price: 663,
    description:
      "Delicious Jeera Kulcha Classic prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.86
  },
  {
    id: "new-163",
    name: "Truffle Noodles Bowl",
    category: "Breads/Rice",
    price: 457,
    description:
      "Delicious Truffle Noodles Bowl prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.57
  },
  {
    id: "new-164",
    name: "Plain Noodles Deluxe",
    category: "Breads/Rice",
    price: 597,
    description:
      "Delicious Plain Noodles Deluxe prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.89
  },
  {
    id: "new-165",
    name: "Butter Paratha Combo",
    category: "Breads/Rice",
    price: 180,
    description:
      "Delicious Butter Paratha Combo prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.71
  },
  {
    id: "new-166",
    name: "Jeera Risotto Combo",
    category: "Breads/Rice",
    price: 288,
    description:
      "Delicious Jeera Risotto Combo prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.87
  },
  {
    id: "new-167",
    name: "Truffle Biryani Bowl",
    category: "Breads/Rice",
    price: 707,
    description:
      "Delicious Truffle Biryani Bowl prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.77
  },
  {
    id: "new-168",
    name: "Mint Naan Deluxe",
    category: "Breads/Rice",
    price: 454,
    description:
      "Delicious Mint Naan Deluxe prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.94
  },
  {
    id: "new-169",
    name: "Butter Noodles Special",
    category: "Breads/Rice",
    price: 895,
    description:
      "Delicious Butter Noodles Special prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.96
  },
  {
    id: "new-170",
    name: "Garlic Roti Combo",
    category: "Breads/Rice",
    price: 160,
    description:
      "Delicious Garlic Roti Combo prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.73
  },
  {
    id: "new-171",
    name: "Cheese Risotto with Herbs",
    category: "Breads/Rice",
    price: 275,
    description:
      "Delicious Cheese Risotto with Herbs prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.74
  },
  {
    id: "new-172",
    name: "Garlic Pulao Deluxe",
    category: "Breads/Rice",
    price: 552,
    description:
      "Delicious Garlic Pulao Deluxe prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.96
  },
  {
    id: "new-173",
    name: "Spicy Risotto Classic",
    category: "Breads/Rice",
    price: 461,
    description:
      "Delicious Spicy Risotto Classic prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.84
  },
  {
    id: "new-174",
    name: "Saffron Noodles Special",
    category: "Breads/Rice",
    price: 892,
    description:
      "Delicious Saffron Noodles Special prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.64
  },
  {
    id: "new-175",
    name: "Mint Naan Combo",
    category: "Breads/Rice",
    price: 810,
    description:
      "Delicious Mint Naan Combo prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.48
  },
  {
    id: "new-176",
    name: "Mango Cheesecake Truffle",
    category: "Desserts",
    price: 210,
    description:
      "Delicious Mango Cheesecake Truffle prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.54
  },
  {
    id: "new-177",
    name: "Coffee Pudding Special",
    category: "Desserts",
    price: 265,
    description:
      "Delicious Coffee Pudding Special prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.87
  },
  {
    id: "new-178",
    name: "Coffee Rasmalai Surprise",
    category: "Desserts",
    price: 160,
    description:
      "Delicious Coffee Rasmalai Surprise prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.54
  },
  {
    id: "new-179",
    name: "Hazelnut Tiramisu Truffle",
    category: "Desserts",
    price: 396,
    description:
      "Delicious Hazelnut Tiramisu Truffle prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["nuts"],
    complementaryIds: [],
    popularScore: 0.68
  },
  {
    id: "new-180",
    name: "Strawberry Panna Cotta Sundae",
    category: "Desserts",
    price: 178,
    description:
      "Delicious Strawberry Panna Cotta Sundae prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.45
  },
  {
    id: "new-181",
    name: "Strawberry Tart Truffle",
    category: "Desserts",
    price: 354,
    description:
      "Delicious Strawberry Tart Truffle prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.77
  },
  {
    id: "new-182",
    name: "Pistachio Mousse Bowl",
    category: "Desserts",
    price: 129,
    description:
      "Delicious Pistachio Mousse Bowl prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.78
  },
  {
    id: "new-183",
    name: "Mango Brownie Cake",
    category: "Desserts",
    price: 373,
    description:
      "Delicious Mango Brownie Cake prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.47
  },
  {
    id: "new-184",
    name: "Coffee Mousse Bites",
    category: "Desserts",
    price: 261,
    description:
      "Delicious Coffee Mousse Bites prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.87
  },
  {
    id: "new-185",
    name: "Hazelnut Ice Cream Truffle",
    category: "Desserts",
    price: 323,
    description:
      "Delicious Hazelnut Ice Cream Truffle prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["nuts"],
    complementaryIds: [],
    popularScore: 0.41
  },
  {
    id: "new-186",
    name: "Coffee Mousse Surprise",
    category: "Desserts",
    price: 282,
    description:
      "Delicious Coffee Mousse Surprise prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.55
  },
  {
    id: "new-187",
    name: "Mango Gulab Jamun Surprise",
    category: "Desserts",
    price: 347,
    description:
      "Delicious Mango Gulab Jamun Surprise prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.73
  },
  {
    id: "new-188",
    name: "Strawberry Gulab Jamun Delight",
    category: "Desserts",
    price: 349,
    description:
      "Delicious Strawberry Gulab Jamun Delight prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.51
  },
  {
    id: "new-189",
    name: "Coffee Rasmalai Cake",
    category: "Desserts",
    price: 264,
    description:
      "Delicious Coffee Rasmalai Cake prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.56
  },
  {
    id: "new-190",
    name: "Rose Brownie Cake",
    category: "Desserts",
    price: 382,
    description:
      "Delicious Rose Brownie Cake prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.71
  },
  {
    id: "new-191",
    name: "Rose Panna Cotta Special",
    category: "Desserts",
    price: 250,
    description:
      "Delicious Rose Panna Cotta Special prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.72
  },
  {
    id: "new-192",
    name: "Chocolate Brownie Truffle",
    category: "Desserts",
    price: 99,
    description:
      "Delicious Chocolate Brownie Truffle prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.7
  },
  {
    id: "new-193",
    name: "Mango Pudding Truffle",
    category: "Desserts",
    price: 108,
    description:
      "Delicious Mango Pudding Truffle prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.61
  },
  {
    id: "new-194",
    name: "Saffron Ice Cream Special",
    category: "Desserts",
    price: 221,
    description:
      "Delicious Saffron Ice Cream Special prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.44
  },
  {
    id: "new-195",
    name: "Strawberry Tiramisu Cake",
    category: "Desserts",
    price: 297,
    description:
      "Delicious Strawberry Tiramisu Cake prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.8
  },
  {
    id: "new-196",
    name: "Saffron Panna Cotta Bites",
    category: "Desserts",
    price: 177,
    description:
      "Delicious Saffron Panna Cotta Bites prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.59
  },
  {
    id: "new-197",
    name: "Rose Ice Cream Cake",
    category: "Desserts",
    price: 263,
    description:
      "Delicious Rose Ice Cream Cake prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.71
  },
  {
    id: "new-198",
    name: "Hazelnut Gulab Jamun Bites",
    category: "Desserts",
    price: 121,
    description:
      "Delicious Hazelnut Gulab Jamun Bites prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["nuts"],
    complementaryIds: [],
    popularScore: 0.48
  },
  {
    id: "new-199",
    name: "Hazelnut Tiramisu Delight",
    category: "Desserts",
    price: 202,
    description:
      "Delicious Hazelnut Tiramisu Delight prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["nuts"],
    complementaryIds: [],
    popularScore: 0.51
  },
  {
    id: "new-200",
    name: "Saffron Rasmalai Bites",
    category: "Desserts",
    price: 391,
    description:
      "Delicious Saffron Rasmalai Bites prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.63
  },
  {
    id: "new-201",
    name: "Vanilla Mousse Special",
    category: "Desserts",
    price: 368,
    description:
      "Delicious Vanilla Mousse Special prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.75
  },
  {
    id: "new-202",
    name: "Mango Cheesecake Sundae",
    category: "Desserts",
    price: 286,
    description:
      "Delicious Mango Cheesecake Sundae prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.82
  },
  {
    id: "new-203",
    name: "Hazelnut Rasmalai Truffle",
    category: "Desserts",
    price: 205,
    description:
      "Delicious Hazelnut Rasmalai Truffle prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["nuts"],
    complementaryIds: [],
    popularScore: 0.95
  },
  {
    id: "new-204",
    name: "Strawberry Gulab Jamun Sundae",
    category: "Desserts",
    price: 338,
    description:
      "Delicious Strawberry Gulab Jamun Sundae prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.44
  },
  {
    id: "new-205",
    name: "Saffron Rasmalai Delight",
    category: "Desserts",
    price: 311,
    description:
      "Delicious Saffron Rasmalai Delight prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.87
  },
  {
    id: "new-206",
    name: "Pistachio Panna Cotta Special",
    category: "Desserts",
    price: 235,
    description:
      "Delicious Pistachio Panna Cotta Special prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.83
  },
  {
    id: "new-207",
    name: "Saffron Mousse Truffle",
    category: "Desserts",
    price: 138,
    description:
      "Delicious Saffron Mousse Truffle prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.97
  },
  {
    id: "new-208",
    name: "Mango Ice Cream Truffle",
    category: "Desserts",
    price: 150,
    description:
      "Delicious Mango Ice Cream Truffle prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.71
  },
  {
    id: "new-209",
    name: "Chocolate Tiramisu Surprise",
    category: "Desserts",
    price: 197,
    description:
      "Delicious Chocolate Tiramisu Surprise prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.55
  },
  {
    id: "new-210",
    name: "Saffron Rasmalai Surprise",
    category: "Desserts",
    price: 190,
    description:
      "Delicious Saffron Rasmalai Surprise prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.73
  },
  {
    id: "new-211",
    name: "Classic Tea Special",
    category: "Beverages",
    price: 138,
    description:
      "Delicious Classic Tea Special prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.82
  },
  {
    id: "new-212",
    name: "Minty Kombucha Frappe",
    category: "Beverages",
    price: 157,
    description:
      "Delicious Minty Kombucha Frappe prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.67
  },
  {
    id: "new-213",
    name: "Creamy Smoothie",
    category: "Beverages",
    price: 148,
    description:
      "Delicious Creamy Smoothie prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.5
  },
  {
    id: "new-214",
    name: "Iced Margarita Special",
    category: "Beverages",
    price: 134,
    description:
      "Delicious Iced Margarita Special prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.8
  },
  {
    id: "new-215",
    name: "Creamy Lemonade Frappe",
    category: "Beverages",
    price: 293,
    description:
      "Delicious Creamy Lemonade Frappe prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.78
  },
  {
    id: "new-216",
    name: "Classic Lemonade Blend",
    category: "Beverages",
    price: 145,
    description:
      "Delicious Classic Lemonade Blend prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.48
  },
  {
    id: "new-217",
    name: "Iced Tea Blend",
    category: "Beverages",
    price: 99,
    description:
      "Delicious Iced Tea Blend prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.79
  },
  {
    id: "new-218",
    name: "Sparkling Lemonade",
    category: "Beverages",
    price: 371,
    description:
      "Delicious Sparkling Lemonade prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.76
  },
  {
    id: "new-219",
    name: "Creamy Shake Special",
    category: "Beverages",
    price: 199,
    description:
      "Delicious Creamy Shake Special prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.92
  },
  {
    id: "new-220",
    name: "Spiced Lemonade Mocktail",
    category: "Beverages",
    price: 390,
    description:
      "Delicious Spiced Lemonade Mocktail prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.8
  },
  {
    id: "new-221",
    name: "Hot Shake Frappe",
    category: "Beverages",
    price: 275,
    description:
      "Delicious Hot Shake Frappe prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.74
  },
  {
    id: "new-222",
    name: "Creamy Lassi Refresher",
    category: "Beverages",
    price: 360,
    description:
      "Delicious Creamy Lassi Refresher prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.48
  },
  {
    id: "new-223",
    name: "Iced Mojito Cooler",
    category: "Beverages",
    price: 130,
    description:
      "Delicious Iced Mojito Cooler prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.72
  },
  {
    id: "new-224",
    name: "Creamy Cola Refresher",
    category: "Beverages",
    price: 99,
    description:
      "Delicious Creamy Cola Refresher prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.88
  },
  {
    id: "new-225",
    name: "Fresh Mojito Blend",
    category: "Beverages",
    price: 155,
    description:
      "Delicious Fresh Mojito Blend prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.91
  },
  {
    id: "new-226",
    name: "Minty Tea with Boba",
    category: "Beverages",
    price: 320,
    description:
      "Delicious Minty Tea with Boba prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.63
  },
  {
    id: "new-227",
    name: "Iced Smoothie Blend",
    category: "Beverages",
    price: 294,
    description:
      "Delicious Iced Smoothie Blend prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.66
  },
  {
    id: "new-228",
    name: "Classic Margarita Frappe",
    category: "Beverages",
    price: 187,
    description:
      "Delicious Classic Margarita Frappe prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.51
  },
  {
    id: "new-229",
    name: "Fresh Smoothie with Boba",
    category: "Beverages",
    price: 283,
    description:
      "Delicious Fresh Smoothie with Boba prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.49
  },
  {
    id: "new-230",
    name: "Minty Mojito",
    category: "Beverages",
    price: 163,
    description:
      "Delicious Minty Mojito prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.44
  },
  {
    id: "new-231",
    name: "Creamy Lassi Infusion",
    category: "Beverages",
    price: 172,
    description:
      "Delicious Creamy Lassi Infusion prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.69
  },
  {
    id: "new-232",
    name: "Spiced Lassi",
    category: "Beverages",
    price: 168,
    description:
      "Delicious Spiced Lassi prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.78
  },
  {
    id: "new-233",
    name: "Minty Tea Special",
    category: "Beverages",
    price: 332,
    description:
      "Delicious Minty Tea Special prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.81
  },
  {
    id: "new-234",
    name: "Fresh Kombucha Refresher",
    category: "Beverages",
    price: 191,
    description:
      "Delicious Fresh Kombucha Refresher prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.65
  },
  {
    id: "new-235",
    name: "Fresh Tea Mocktail",
    category: "Beverages",
    price: 295,
    description:
      "Delicious Fresh Tea Mocktail prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.51
  },
  {
    id: "new-236",
    name: "Iced Lemonade Mocktail",
    category: "Beverages",
    price: 102,
    description:
      "Delicious Iced Lemonade Mocktail prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.9
  },
  {
    id: "new-237",
    name: "Fruity Cola",
    category: "Beverages",
    price: 355,
    description:
      "Delicious Fruity Cola prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.95
  },
  {
    id: "new-238",
    name: "Hot Mojito Mocktail",
    category: "Beverages",
    price: 286,
    description:
      "Delicious Hot Mojito Mocktail prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.42
  },
  {
    id: "new-239",
    name: "Frozen Smoothie Blend",
    category: "Beverages",
    price: 287,
    description:
      "Delicious Frozen Smoothie Blend prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.68
  },
  {
    id: "new-240",
    name: "Fruity Tea Frappe",
    category: "Beverages",
    price: 139,
    description:
      "Delicious Fruity Tea Frappe prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.83
  },
  {
    id: "new-241",
    name: "Spiced Smoothie",
    category: "Beverages",
    price: 337,
    description:
      "Delicious Spiced Smoothie prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.71
  },
  {
    id: "new-242",
    name: "Iced Lassi with Boba",
    category: "Beverages",
    price: 144,
    description:
      "Delicious Iced Lassi with Boba prepared with authentic ingredients and our signature touch.",
    tags: ["bestseller", "veg"],
    allergens: ["dairy"],
    complementaryIds: [],
    popularScore: 0.77
  },
  {
    id: "new-243",
    name: "Hot Coffee Cooler",
    category: "Beverages",
    price: 138,
    description:
      "Delicious Hot Coffee Cooler prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.72
  },
  {
    id: "new-244",
    name: "Minty Kombucha Special",
    category: "Beverages",
    price: 258,
    description:
      "Delicious Minty Kombucha Special prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.93
  },
  {
    id: "new-245",
    name: "Fruity Cola Infusion",
    category: "Beverages",
    price: 104,
    description:
      "Delicious Fruity Cola Infusion prepared with authentic ingredients and our signature touch.",
    tags: ["new", "veg"],
    allergens: [],
    complementaryIds: [],
    popularScore: 0.7
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// Seed function
// ─────────────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  console.log("🌱  Starting seed...\n");

  // Wipe existing data (order matters due to FK constraints)
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.cartItem.deleteMany();
  await prisma.session.deleteMany();
  await prisma.menuEmbedding.deleteMany();
  await prisma.menuItem.deleteMany();

  console.log("🗑️   Cleared existing records.\n");

  // Build create inputs
  const inputs: Prisma.MenuItemCreateInput[] = ITEMS.map((item) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    price: new Prisma.Decimal(item.price),
    description: item.description,
    imageUrl: imgUrl(item.name),
    tags: item.tags,
    allergens: item.allergens,
    available: true,
    popularScore: item.popularScore,
    complementaryIds: item.complementaryIds,
  }));

  let created = 0;
  for (const input of inputs) {
    await prisma.menuItem.create({ data: input });
    created++;
    console.log(`  ✅  [${created}/${inputs.length}] ${input.name}`);
  }

  console.log(`\n🎉  Seeded ${created} menu items successfully!`);

  // Summary by category
  const categories = await prisma.menuItem.groupBy({
    by: ["category"],
    _count: { id: true },
    orderBy: { category: "asc" },
  });

  console.log("\n📊  Items by category:");
  for (const cat of categories) {
    console.log(`     ${cat.category.padEnd(22)} → ${cat._count.id} items`);
  }
}

main()
  .catch((e) => {
    console.error("❌  Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
