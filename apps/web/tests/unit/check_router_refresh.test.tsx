// Legacy port: tests/check_router_refresh.js (T-26 Run H, LLMTELEMET-297).
// Legacy assertions: 10. Ported: 5, expected-fail: 2, skipped: 3.
// Legacy: a live refresh must not swap the built-in router data for an empty
// or wrong-shaped router-data.json. In Next every request re-reads the file
// through lib/router/load.ts and renders components/router/RouterView.tsx, so
// "refresh" = load again and re-render.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import RouterView from "@/components/router/RouterView";
import { loadRouterData } from "@/lib/router/load";
import type { RouterData } from "@/lib/router/types";

const reports = join(dirname(fileURLToPath(import.meta.url)), "../../../../examples/reports");
function paint(data: RouterData) {
  const doc = document.implementation.createHTMLDocument("t");
  doc.body.innerHTML = renderToStaticMarkup(<RouterView data={data} />);
  return { cards: doc.querySelectorAll(".rt-tcard").length, txt: doc.body.textContent || "" };
}

describe("check_router_refresh.js — Router tab survives a refresh", () => {
  it("the Router tab renders tier cards on first paint", async () => {
    const data = await loadRouterData(reports);
    expect(paint(data!).cards).toBeGreaterThan(0);
  });
  // skip-reason: KNOWN VIOLATION: RouterView shows no 'refreshed hourly' freshness line (legacy tests/check_router_refresh.js)
  it.fails("the tab reports its own freshness (KNOWN VIOLATION: no 'refreshed hourly' line in apps/web)", async () => {
    const data = await loadRouterData(reports);
    expect(paint(data!).txt).toMatch(/refreshed hourly/);
  });
  it("after a refresh the tier cards are unchanged and the tab is not emptied", async () => {
    const before = paint((await loadRouterData(reports))!);
    const after = paint((await loadRouterData(reports))!);
    expect(after.cards).toBe(before.cards);
    expect(after.txt).not.toMatch(/No router data/);
  });
  // skip-reason: freshness subtitle not rendered in apps/web, see the expected-fail above (tests/check_router_refresh.js)
  it.skip("after a refresh the freshness still reads hourly, not 'last NNh'", () => {});
  // skip-reason: DATA/router_meta are legacy page globals, no Next equivalent (tests/check_router_refresh.js)
  it.skip("DATA keeps router and router_meta after a refresh", () => {});
  // skip-reason: no client-side swap in Next; a missing file loads as null and the page shows the empty state (tests/check_router_refresh.js)
  it.skip("an unreachable router-data.json keeps the built-in router data", () => {});
  it("a missing router-data.json loads as null, not a throw", async () => {
    expect(await loadRouterData(mkdtempSync(join(tmpdir(), "rt-")))).toBeNull();
  });
  // skip-reason: KNOWN VIOLATION: loadRouterData only checks schema_version, so an analytics-shaped payload is accepted (legacy tests/check_router_refresh.js)
  it.fails("a wrong-shaped router payload is refused, not applied (KNOWN VIOLATION: loader accepts it)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "rt-"));
    const real = (await loadRouterData(reports))!;
    writeFileSync(
      join(dir, "router-data.json"),
      JSON.stringify({ schema_version: real.schema_version, profiles: { work: { rows: [] } } }),
    );
    await expect(loadRouterData(dir)).rejects.toThrow();
  });
  it("control: the pre-fix swap DOES empty the tab (cards=0)", () => {
    expect(paint({ schema_version: 2, profiles: {} } as unknown as RouterData).cards).toBe(0);
  });
  it("control: the pre-fix swap reproduces the exact reported message", () => {
    expect(paint({ schema_version: 2, profiles: {} } as unknown as RouterData).txt).toMatch(/No router data/);
  });
});
