/**
 * GET /api/health: public liveness + version probe, port of serve.py's
 * health_payload(). {"status":"ok","service":"llm-telemetry-<env>",
 * "version":"<semver>","build":<int>,"lastUpdated":"<iso8601>"}.
 *
 * No auth, no cookies, no DB/network access, no secrets or hostnames.
 * Version + build come from the single source of truth (version.json),
 * generated into lib/version.ts by scripts/bump-version.mjs so the bundler
 * inlines them at build time (never written down twice). lastUpdated is the
 * build/commit time injected at build time: prefer .buildstamp.json written
 * by the prebuild hook, else the source git commit time, else a stable
 * fallback — never a live clock.
 *
 * Env label comes from APP_ENV / NODE_ENV (production/development shortened
 * to prod/dev); with neither set it reads "dev" so an unconfigured process
 * never claims to be production.
 */

import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

import { APP_BUILD, APP_VERSION } from "../version";

export const HEALTH_SERVICE = "llm-telemetry";

const ENV_ALIASES: Record<string, string> = { production: "prod", development: "dev" };

export interface HealthPayload {
  status: "ok";
  service: string;
  version: string;
  build: number;
  lastUpdated: string;
}

function isoUtc(tsMs: number): string {
  return new Date(tsMs).toISOString().replace(/\.\d{3}Z$/, "Z");
}

function readBuildStamp(): string | null {
  // Written by scripts/write-buildstamp.mjs (prebuild). Located at apps/web/.buildstamp.json.
  const candidates = [
    path.join(process.cwd(), ".buildstamp.json"),
    path.join(process.cwd(), "apps/web/.buildstamp.json"),
  ];
  for (const p of candidates) {
    try {
      const j = JSON.parse(readFileSync(p, "utf8")) as { lastUpdated?: unknown };
      if (typeof j.lastUpdated === "string" && j.lastUpdated.trim()) return j.lastUpdated.trim();
    } catch {
      // try next
    }
  }
  return null;
}

function readGitCommitTime(): string | null {
  for (const cwd of [process.cwd(), path.join(process.cwd(), "..", "..")]) {
    try {
      const out = execSync("git log -1 --format=%cI", {
        cwd,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 2000,
      }).trim();
      if (out) {
        const d = new Date(out);
        if (!Number.isNaN(d.getTime())) return isoUtc(d.getTime());
      }
    } catch {
      // try next
    }
  }
  return null;
}

export function lastUpdated(): string {
  return readBuildStamp() ?? readGitCommitTime() ?? "1970-01-01T00:00:00Z";
}

export function healthPayload(env: Record<string, string | undefined> = process.env): HealthPayload {
  const raw = (env.APP_ENV || env.NODE_ENV || "dev").trim().toLowerCase();
  const alias = ENV_ALIASES[raw] ?? raw;
  const label = alias.replace(/[^a-z0-9_-]/g, "").slice(0, 16) || "dev";
  return {
    status: "ok",
    service: `${HEALTH_SERVICE}-${label}`,
    version: APP_VERSION,
    build: APP_BUILD,
    lastUpdated: lastUpdated(),
  };
}

export function handleHealthGet(env: Record<string, string | undefined> = process.env): Response {
  return new Response(JSON.stringify(healthPayload(env)), {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
