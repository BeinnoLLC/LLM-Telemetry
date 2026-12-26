// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { createQaHandler, qaEnv, qaReporter } from "../../lib/qa/qa-report";

const baseEnv = (overrides: Record<string, string | undefined> = {}) => ({
  QA_WIDGET_ENABLED: "1",
  QA_ALLOWED_EMAILS: "tester@example.test",
  PLANE_API_KEY: "test-key",
  PLANE_BASE_URL: "https://plane.test",
  PLANE_WORKSPACE_SLUG: "beinno",
  PLANE_PROJECT_ID: "project-1",
  PLANE_PROJECT_IDENTIFIER: "LLMTELEMET",
  PLANE_STATE_ID: "state-1",
  QA_LLM_BASE_URL: "https://llm.test/v1",
  QA_LLM_MODEL: "test-model",
  ...overrides,
});

const reporter = { id: "tester-1", email: "tester@example.test" };

function request(action: string, init: RequestInit = {}) {
  const method = init.method ?? "POST";
  return new Request(`https://dashboard.test/api/qa-report/${action}`, {
    ...(method === "GET" ? {} : { body: "{}" }),
    ...init,
    method,
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
  });
}

describe("QA widget integration", () => {
  it("defaults the Plane project to LLMTELEMET unless the server names another", () => {
    expect(qaEnv({})["PLANE_PROJECT_IDENTIFIER"]).toBe("LLMTELEMET");
    expect(qaEnv({ PLANE_PROJECT_IDENTIFIER: "OTHER" })["PLANE_PROJECT_IDENTIFIER"]).toBe("OTHER");
  });

  it("resolves an allowlisted reporter from a configured trusted header only", async () => {
    const headers = new Headers({
      "x-auth-request-email": "tester@example.test",
      "x-auth-request-user": "tester-1",
    });
    expect(qaReporter(headers, {})).toBeNull();
    expect(
      qaReporter(headers, {
        QA_REPORTER_EMAIL_HEADER: "X-Auth-Request-Email",
        QA_REPORTER_ID_HEADER: "X-Auth-Request-User",
      }),
    ).toEqual(reporter);
    expect(
      qaReporter(new Headers({ "x-auth-request-email": "tester@example.test", "sec-fetch-site": "cross-site" }), {
        QA_REPORTER_EMAIL_HEADER: "x-auth-request-email",
      }),
    ).toBeNull();
  });

  it("keeps every endpoint off while QA_WIDGET_ENABLED is unset", async () => {
    const handler = createQaHandler({
      env: () => ({}),
      getReporter: () => reporter,
      fetchImpl: vi.fn(),
    });
    const config = await handler.GET(request("config", { method: "GET" }));
    expect(config.status).toBe(200);
    expect(await config.json()).toEqual({ enabled: false });
    const format = await handler.POST(request("format"));
    expect(format.status).toBe(404);
  });

  it("refuses signed-out and non-allowlisted callers, then accepts an allowlisted reporter", async () => {
    const env = baseEnv();
    const fetchImpl = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("/projects/")) {
        return new Response(
          JSON.stringify({ id: "project-1", identifier: "LLMTELEMET", name: "LLM Telemetry" }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
    });

    const signedOut = createQaHandler({
      env: () => env,
      getReporter: () => null,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect((await signedOut.POST(request("format"))).status).toBe(401);

    const outsider = createQaHandler({
      env: () => env,
      getReporter: () => ({ id: "other", email: "other@example.test" }),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect((await outsider.POST(request("format"))).status).toBe(403);

    const allowed = createQaHandler({
      env: () => env,
      getReporter: () => reporter,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const config = await allowed.GET(request("config", { method: "GET" }));
    expect(config.status).toBe(200);
    expect(await config.json()).toMatchObject({ enabled: true });
  });
});
