export const QA_NO_SCREENSHOT_ROUTES: readonly string[] = [
  "/settings",
  "/sessions",
  "/logs",
  "/detail",
];

export function isForeignRequest(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  return site !== null && site !== "same-origin" && site !== "none";
}
