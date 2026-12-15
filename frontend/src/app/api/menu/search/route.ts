/**
 * GET /api/menu/search?q=
 *
 * Returns menu items matching the search query.
 * - DB performs ILIKE search on name and description (server-side fallback)
 * - Client uses Fuse.js for fuzzy filtering on the full list
 *
 * Response: { items: MenuItem[] }
 */

import { db } from "@/lib/db";
import { getFallbackMenu, searchFallbackMenu, withDbTimeout } from "@/lib/menu-fallback";
import { type NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<NextResponse> {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q")?.trim() ?? "").slice(0, 100);
  try {

    if (!q) {
      // No query — return all available items (client will filter with Fuse.js)
      const items = await withDbTimeout(db.menuItem.findMany({
        where: { available: true },
        orderBy: { popularScore: "desc" },
      }));
      return NextResponse.json({ items });
    }

    // DB ILIKE search as fallback for server-side filtering
    const items = await withDbTimeout(db.menuItem.findMany({
      where: {
        available: true,
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { description: { contains: q, mode: "insensitive" } },
        ],
      },
      orderBy: { popularScore: "desc" },
    }));

    return NextResponse.json({ items });
  } catch (error) {
    console.error("[GET /api/menu/search] DB unavailable, using snapshot:", error);
    const items = q ? searchFallbackMenu(q) : getFallbackMenu();
    return NextResponse.json({ items, source: "fallback" });
  }
}
