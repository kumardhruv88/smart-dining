/**
 * GET /api/menu
 *
 * Returns all available menu items, most popular first.
 * Falls back to the bundled snapshot if Postgres is unreachable, so the menu
 * (and the AI service, which loads its catalogue from here) keep working.
 *
 * Response: { items: MenuItem[], source: "database" | "fallback" }
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getFallbackMenu, withDbTimeout } from "@/lib/menu-fallback";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const items = await withDbTimeout(
      prisma.menuItem.findMany({
        where: { available: true },
        orderBy: { popularScore: "desc" },
      })
    );
    if (items.length > 0) {
      return NextResponse.json(
        { items, source: "database" },
        { headers: { "Cache-Control": "s-maxage=60, stale-while-revalidate=300" } }
      );
    }
    console.warn("[MENU] Database returned 0 items — serving bundled snapshot.");
  } catch (error) {
    console.error("[MENU] Database unavailable — serving bundled snapshot:", error);
  }

  return NextResponse.json(
    { items: getFallbackMenu(), source: "fallback" },
    { headers: { "Cache-Control": "no-store", "X-Menu-Source": "fallback" } }
  );
}
