/**
 * GET /api/health: public liveness + version probe, port of serve.py's
 * health_payload(). {"status":"ok","service":"llm-telemetry-<env>","version":"<package version>"}.
 *
 * No auth, no cookies, no filesystem/DB/network access, no secrets or
 * hostnames. The version is imported from this app's package.json, so the
 * bundler inlines it at build time and it is never written down twice. The
 * env label comes from the existing APP_ENV / NODE_ENV variables (production
 * and development are shortened to prod and dev); with neither set it reads
 * "dev" so an unconfigured process never claims to be production.
 */

import pkg from "../../package.json";

export const HEALTH_SERVICE = "llm-telemetry";

const ENV_ALIASES: Record<string, string> = { production: "prod", development: "dev" };

export interface HealthPayload {
  status: "ok";
  service: string;
  version: string;
}

export function healthPayload(env: Record<string, string | undefined> = process.env): HealthPayload {
  const raw = (env.APP_ENV || env.NODE_ENV || "dev").trim().toLowerCase();
  const alias = ENV_ALIASES[raw] ?? raw;
  const label = alias.replace(/[^a-z0-9_-]/g, "").slice(0, 16) || "dev";
  return { status: "ok", service: `${HEALTH_SERVICE}-${label}`, version: pkg.version };
}

export function handleHealthGet(env: Record<string, string | undefined> = process.env): Response {
  return new Response(JSON.stringify(healthPayload(env)), {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
