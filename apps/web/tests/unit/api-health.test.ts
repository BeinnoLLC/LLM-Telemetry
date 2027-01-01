// @vitest-environment node
/** GET /api/health: shape, env label rules, headers, route wiring. No service is used. */
import { describe, expect, it } from "vitest";

import { handleHealthGet, healthPayload } from "../../lib/api/health";
import { GET } from "../../app/api/health/route";
import { APP_BUILD, APP_VERSION } from "../../lib/version";

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

describe("healthPayload", () => {
  it("is exactly status/service/version/build/lastUpdated with the canonical version+build", () => {
    const p = healthPayload({});
    expect(p.status).toBe("ok");
    expect(p.service).toBe("llm-telemetry-dev");
    expect(p.version).toBe(APP_VERSION);
    expect(p.build).toBe(APP_BUILD);
    expect(typeof p.lastUpdated).toBe("string");
    expect(p.lastUpdated).toMatch(ISO_RE);
    expect(Object.keys(p)).toEqual(["status", "service", "version", "build", "lastUpdated"]);
  });

  it("maps NODE_ENV / APP_ENV to the env label, APP_ENV winning", () => {
    expect(healthPayload({ NODE_ENV: "production" }).service).toBe("llm-telemetry-prod");
    expect(healthPayload({ NODE_ENV: "development" }).service).toBe("llm-telemetry-dev");
    expect(healthPayload({ APP_ENV: "staging", NODE_ENV: "production" }).service).toBe("llm-telemetry-staging");
  });

  it("sanitises the label", () => {
    expect(healthPayload({ APP_ENV: "a/b c\n" }).service).toBe("llm-telemetry-abc");
    expect(healthPayload({ APP_ENV: "///" }).service).toBe("llm-telemetry-dev");
  });
});

describe("GET /api/health", () => {
  it("returns 200 JSON, no-store, no cookies", async () => {
    const res = handleHealthGet({ APP_ENV: "prod" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("set-cookie")).toBeNull();
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("llm-telemetry-prod");
    expect(body.version).toBe(APP_VERSION);
    expect(body.build).toBe(APP_BUILD);
    expect(body.lastUpdated).toMatch(ISO_RE);
  });

  it("the App Router export is wired and dynamic", async () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("ok");
  });
});
