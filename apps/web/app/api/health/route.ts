/**
 * Thin App Router wrapper around the health port (lib/api/health.ts).
 * Public on purpose: there is no middleware in this app, so nothing can
 * redirect it to a login or locale route.
 */

import { handleHealthGet } from "@/lib/api/health";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(): Response {
  return handleHealthGet(process.env);
}
