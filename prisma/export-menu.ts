/**
 * prisma/export-menu.ts
 *
 * Writes the menu (from menu-data.ts) as JSON snapshots that ship with each app:
 *   - frontend/src/data/menu.json            → /api/menu fallback when Postgres is down
 *   - smart-dining-backend/data/menu.json    → AI service fallback when the Next.js API is down
 *
 * Run after editing the menu:  npx tsx prisma/export-menu.ts
 */

import { writeFileSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { ITEMS, imgUrl } from "./menu-data";

const items = ITEMS.map((item) => ({
  id: item.id,
  name: item.name,
  category: item.category,
  price: item.price,
  description: item.description,
  imageUrl: imgUrl(item.name),
  tags: item.tags,
  allergens: item.allergens,
  available: true,
  popularScore: item.popularScore,
  complementaryIds: item.complementaryIds,
})).sort((a, b) => b.popularScore - a.popularScore);

const root = join(__dirname, "..");
const targets = [
  join(root, "frontend", "src", "data", "menu.json"),
  join(root, "smart-dining-backend", "data", "menu.json"),
];

for (const target of targets) {
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, JSON.stringify({ items }, null, 2) + "\n", "utf8");
  console.log(`Wrote ${items.length} items → ${target}`);
}
