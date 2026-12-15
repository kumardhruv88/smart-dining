/**
 * src/lib/internal-auth.ts
 *
 * Authenticates server-to-server calls from the FastAPI AI service.
 *
 * The AI service sends `x-internal-key: <INTERNAL_API_KEY>`. Comparison is
 * constant-time. If INTERNAL_API_KEY is not configured, the legacy
 * `x-internal-request: true` header is accepted so existing deployments keep
 * working — set INTERNAL_API_KEY on both Vercel and HF to close that gap.
 */

import { timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";

let warned = false;

export function isInternalRequest(req: NextRequest): boolean {
  const expected = process.env.INTERNAL_API_KEY;

  if (!expected) {
    if (!warned) {
      console.warn(
        "[internal-auth] INTERNAL_API_KEY is not set — accepting legacy x-internal-request header. " +
          "Set INTERNAL_API_KEY on Vercel and the AI service to secure internal routes."
      );
      warned = true;
    }
    return req.headers.get("x-internal-request") === "true";
  }

  const provided = req.headers.get("x-internal-key") ?? "";
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
