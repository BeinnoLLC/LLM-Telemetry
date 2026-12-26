import { planeDefaultsFor } from "@beinno/qa-widget";
import { createNextQaReportHandler, readQaServerConfig } from "@beinno/qa-widget/server";
import type { QaReporter } from "@beinno/qa-widget";

import { isForeignRequest, QA_NO_SCREENSHOT_ROUTES } from "./qa-report.rules";

type Env = Record<string, string | undefined>;

export { QA_NO_SCREENSHOT_ROUTES };

export function qaEnv(env: Env): Env {
  const plane = planeDefaultsFor("LLMTELEMET");
  return {
    ...env,
    PLANE_BASE_URL: env["PLANE_BASE_URL"] || plane?.baseUrl,
    PLANE_WORKSPACE_SLUG: env["PLANE_WORKSPACE_SLUG"] || plane?.workspaceSlug,
    PLANE_PROJECT_ID: env["PLANE_PROJECT_ID"] || plane?.projectId,
    PLANE_PROJECT_IDENTIFIER: env["PLANE_PROJECT_IDENTIFIER"] || plane?.projectIdentifier,
    PLANE_STATE_ID: env["PLANE_STATE_ID"] || plane?.stateId,
  };
}

/**
 * Resolves a signed-in tester from an identity header supplied by a trusted proxy.
 * Without QA_REPORTER_EMAIL_HEADER the app has no session, so dev/test sites use
 * anonymous reporting (QA_ALLOW_ANONYMOUS + QA_ANON_SECRET).
 */
export function qaReporter(headers: Headers, env: Env = process.env): QaReporter | null {
  if (isForeignRequest(headers)) return null;
  const emailHeader = env["QA_REPORTER_EMAIL_HEADER"]?.trim().toLowerCase();
  if (!emailHeader) return null;
  const email = headers.get(emailHeader)?.trim();
  if (!email) return null;
  const idHeader = env["QA_REPORTER_ID_HEADER"]?.trim().toLowerCase();
  const id = idHeader ? headers.get(idHeader)?.trim() : undefined;
  return id ? { id, email } : { email };
}

export function createQaHandler({
  env = () => process.env,
  getReporter = (request: Request) => qaReporter(request.headers, env()),
  fetchImpl,
}: {
  env?: () => Env;
  getReporter?: (request: Request) => QaReporter | null | Promise<QaReporter | null>;
  fetchImpl?: typeof fetch;
} = {}) {
  return createNextQaReportHandler({
    config: () => readQaServerConfig(qaEnv(env())),
    source: "LLM Telemetry QA widget",
    appVersion: env()["NEXT_PUBLIC_APP_VERSION"],
    excludedRoutes: [...QA_NO_SCREENSHOT_ROUTES],
    getReporter,
    ...(fetchImpl ? { fetchImpl } : {}),
  });
}
