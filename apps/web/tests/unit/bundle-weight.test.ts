// @vitest-environment node
// T-26 (LLMTELEMET-297): route/bundle weight budget for the Next.js build,
// replacing tests/test_page_weight.py (which metered examples/reports/dashboard.html
// — one committed HGE file with no meaning once Next builds the UI).
//
// Reads apps/web/.next only: no build, no network. A build regression is what
// this catches; a missing .next is the one legitimate skip (a fresh clone has
// not built yet), and it is loud, never silent. When .next IS there and cannot
// be read, that is a failure, not a skip.
//
// Sizes are gzipped bytes, which is what `next build` prints as "First Load JS"
// and what the browser actually downloads for these chunks.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

const appRoot = fileURLToPath(new URL("../..", import.meta.url));
const nextDir = join(appRoot, ".next");
const manifestPath = join(nextDir, "app-build-manifest.json");
const hasBuild = existsSync(manifestPath);

/**
 * First-load JS budget per route, KiB gzipped, as `next build` reports it.
 * Rationale: budgets sit ~15% above today's sizes so real growth is a decision
 * (trim it, or raise the number here in the same commit), not a surprise.
 * Update the table and the README together — the last test checks the README.
 */
const ROUTE_BUDGETS_KB: Record<string, number> = {
  "/page": 140, // home dashboard, heaviest route at 121 KB
  "/sessions/page": 135, // sessions tree + timeline, 119 KB
  "/detail/page": 135, // detail drawer, 118 KB
  "/life/page": 135, // life view, 117 KB
  "/health/page": 132, // 115 KB
  "/prices/page": 132, // 114 KB
  "/usage/page": 130, // 113 KB
  "/logs/page": 130, // 112 KB
  "/rankings/page": 130, // 111 KB
  "/flow/page": 130, // 111 KB
  "/layout": 128, // shared shell, 110 KB
  "/router/page": 125, // 107 KB
  "/settings/page": 125, // 105 KB
  "/orchestration/page": 122, // 103 KB
  "/cost/page": 122, // 103 KB
  "/kanban/page": 120, // 102 KB
  "/quota/page": 120, // 101 KB
  "/_not-found/page": 120, // 101 KB
};
/** API routes and `/[view]` only load the shared runtime: one honest cap. */
const DEFAULT_ROUTE_BUDGET_KB = 120;
/** CSS is shared app-wide; one total keeps the whole stylesheet honest. */
const TOTAL_CSS_BUDGET_KB = 40; // today 21 KB gzipped across all route sheets
/** A truncated/empty build still fits every budget: floors catch that. */
const MIN_ROUTE_BUDGET_USED_KB = 40;
/** Routes must not silently disappear from the build. */
const MIN_ROUTES = 20;

const KB = 1024;
const gzippedSize = (file: string) => gzipSync(readFileSync(file)).length;

function routeSizes(): { route: string; bytes: number }[] {
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    pages: Record<string, string[]>;
  };
  return Object.entries(manifest.pages).map(([route, files]) => ({
    route,
    bytes: files.reduce((sum, file) => sum + gzippedSize(join(nextDir, file)), 0),
  }));
}

function totalCssBytes(): number {
  const cssDir = join(nextDir, "static", "css");
  if (!existsSync(cssDir)) return 0;
  return readdirSync(cssDir)
    .filter((name) => name.endsWith(".css"))
    .reduce((sum, name) => sum + gzippedSize(join(cssDir, name)), 0);
}

const readme = readFileSync(join(appRoot, "README.md"), "utf8");

describe.skipIf(!hasBuild)("next build weight budget", () => {
  it("every route's first-load JS stays inside its documented budget", () => {
    const sizes = routeSizes();
    const over = sizes
      .filter(({ route, bytes }) => bytes > (ROUTE_BUDGETS_KB[route] ?? DEFAULT_ROUTE_BUDGET_KB) * KB)
      .map(
        ({ route, bytes }) =>
          `${route}: ${(bytes / KB).toFixed(1)} KiB > ${
            ROUTE_BUDGETS_KB[route] ?? DEFAULT_ROUTE_BUDGET_KB
          } KiB`,
      );
    expect(over, `budgets exceeded:\n${over.join("\n")}\nraise ROUTE_BUDGETS_KB + the README table`).toEqual([]);
  });

  it("no route is truncated to nothing", () => {
    const tiny = routeSizes()
      .filter(({ bytes }) => bytes < MIN_ROUTE_BUDGET_USED_KB * KB)
      .map(({ route, bytes }) => `${route}: ${(bytes / KB).toFixed(1)} KiB`);
    expect(tiny, "a route with almost no first-load JS means the build produced nothing").toEqual([]);
  });

  it("keeps the build's route surface (no silent route loss)", () => {
    expect(routeSizes().length).toBeGreaterThanOrEqual(MIN_ROUTES);
  });

  it("keeps total shared CSS inside its budget", () => {
    const bytes = totalCssBytes();
    expect(bytes, `${(bytes / KB).toFixed(1)} KiB of CSS`).toBeLessThanOrEqual(TOTAL_CSS_BUDGET_KB * KB);
    expect(bytes, "CSS was not emitted at all").toBeGreaterThan(0);
  });

  it("has a budget entry for every built route, or an explicit default", () => {
    const missing = routeSizes()
      .map(({ route }) => route)
      .filter((route) => !(route in ROUTE_BUDGETS_KB))
      .filter((route) => !route.startsWith("/api/") && route !== "/[view]/page");
    expect(missing, "add these routes to ROUTE_BUDGETS_KB with their measured size").toEqual([]);
  });

  it("documents the budget in the app README", () => {
    expect(readme).toContain("Bundle weight budget");
    expect(readme).toContain(String(ROUTE_BUDGETS_KB["/page"]));
    expect(readme).toContain(String(TOTAL_CSS_BUDGET_KB));
  });
});

it.skipIf(hasBuild)("next build weight budget: skipped because .next is absent", () => {
  // Explicit, visible skip: run `npm run build` in apps/web for this gate.
  expect(hasBuild).toBe(false);
});
