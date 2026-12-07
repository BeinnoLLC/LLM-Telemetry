// @vitest-environment node
/** GET /api/health: shape, env label rules, headers, route wiring. No service is used. */
import { describe, expect, it } from "vitest";

import { handleHealthGet, healthPayload } from "../../lib/api/health";
import { GET } from "../../app/api/health/route";
import pkg from "../../package.json";

describe("healthPayload", () => {
  it("is exactly status/service/version with the package.json version", () => {
    expect(healthPayload({})).toEqual({ status: "ok", service: "llm-telemetry-dev", version: pkg.version });
    expect(Object.keys(healthPayload({}))).toEqual(["status", "service", "version"]);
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
    expect(await res.json()).toEqual({ status: "ok", service: "llm-telemetry-prod", version: pkg.version });
  });

  it("the App Router export is wired and dynamic", async () => {
    const res = GET();
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("ok");
  });
});
