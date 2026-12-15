/**
 * prisma/seed.ts
 *
 * Seeds the database with 30 menu items spread across 9 categories.
 * Run via: npm run db:seed
 */


import { PrismaClient, Prisma } from "@prisma/client";
import { ITEMS, imgUrl } from "./menu-data";

const prisma = new PrismaClient();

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
