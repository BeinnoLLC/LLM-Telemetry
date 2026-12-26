"use client";

import { QaWidget } from "@beinno/qa-widget/react";

import { QA_NO_SCREENSHOT_ROUTES } from "@/lib/qa/qa-report.rules";

export default function QaReport() {
  return (
    <QaWidget
      endpoints={{
        configUrl: "/api/qa-report/config",
        formatUrl: "/api/qa-report/format",
        submitUrl: "/api/qa-report/submit",
        transcribeUrl: "/api/qa-report/transcribe",
      }}
      excludedRoutes={QA_NO_SCREENSHOT_ROUTES}
      theme="auto"
    />
  );
}
