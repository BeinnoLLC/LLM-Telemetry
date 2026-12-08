// T-25 RUN A (LLMTELEMET-296): strict Python/Next parity for the Orchestration
// and Kanban views. The frozen privacy-safe fixture is the oracle; the Next
// page is compared against the DOM text/SVG attributes the Python page renders.
// Kanban parity runs on the hand-written non-empty board the fixture build
// bakes in (home-fixture.ts KANBAN_FIXTURE); the sample orchestration edge's
// fixed `last` epoch 1790000000 is unused by the renderer and stays untouched.
import { basename, join, resolve } from "node:path";
import { expect, test } from "@playwright/test";

import { ensureFixture, isThirdPartyAssetError } from "../tests/parity/home-fixture";
import { kbDom } from "../tests/parity/kb-dom";
import { orchDom } from "../tests/parity/orch-dom";
import { resolvePython, startParityOracle } from "../tests/parity/python";

const CWD = process.cwd();
const REPO_ROOT = basename(CWD) === "web" ? resolve(CWD, "..", "..") : CWD;
const WEB_ROOT = join(REPO_ROOT, "apps", "web");
const FROZEN = new Date("2026-09-25T13:51:12Z");

test("Orchestration and Kanban match the Python oracle on identical fixtures", async ({ browser }) => {
  test.setTimeout(120_000);
  const python = resolvePython(WEB_ROOT);
  if (!python) throw new Error("set LLM_TELEMETRY_PARITY_PYTHON to the .venv python");
  const fixture = ensureFixture();
  const oracle = startParityOracle(fixture, python, REPO_ROOT, WEB_ROOT);
  const errors: string[] = [];
  try {
    const port = await oracle.port;
    const contexts = await Promise.all([
      browser.newContext({ timezoneId: "UTC", locale: "en-US", viewport: { width: 1920, height: 1080 } }),
      browser.newContext({ timezoneId: "UTC", locale: "en-US", viewport: { width: 1920, height: 1080 } }),
    ]);
    const [py, next] = await Promise.all(contexts.map((context) => context.newPage()));
    for (const [label, page] of [["python", py], ["next", next]] as const) {
      page.on("console", (message) => {
        if (message.type() === "error" && !isThirdPartyAssetError(message.location().url)) {
          errors.push(`${label}: ${message.text()} @ ${message.location().url}`);
        }
      });
      page.on("response", (response) => {
        if (response.status() >= 400 && !isThirdPartyAssetError(response.url())) {
          errors.push(`${label}: HTTP ${response.status()} ${response.url()}`);
        }
      });
      page.on("pageerror", (error) => errors.push(`${label}: ${error.message}`));
      await page.clock.install({ time: FROZEN });
    }

    // --- Orchestration ---
    await Promise.all([
      py.goto(`http://127.0.0.1:${port}/dashboard.html`),
      next.goto("/orchestration"),
    ]);
    await py.locator('[data-nav="Orchestration"]').click();
    await Promise.all([
      py.locator("#orchview .orch-card").first().waitFor({ state: "attached" }),
      next.locator("#orchview .orch-card").first().waitFor({ state: "attached" }),
    ]);

    const expectedOrch = await orchDom(py);
    const actualOrch = await orchDom(next);
    console.log("T-25 RUN A orch compared " + JSON.stringify({
      sub: expectedOrch.sub,
      viewBox: expectedOrch.svg.viewBox,
      edges: expectedOrch.svg.edgeTitles.length,
      nodes: expectedOrch.svg.nodeNames.length,
    }));
    expect(actualOrch).toEqual(expectedOrch);
    expect(actualOrch.svg.ariaLabel).toBe("Agent orchestration graph");
    expect(errors).toEqual([]);

    // --- Kanban (non-empty hand-written fixture board) ---
    await Promise.all([
      py.locator('[data-nav="Kanban"]').click(),
      next.goto("/kanban"),
    ]);
    await Promise.all([
      py.locator("#kanbanview select#kb-board").waitFor({ state: "attached" }),
      next.locator("#kanbanview select#kb-board").waitFor({ state: "attached" }),
    ]);

    const expectedKb = await kbDom(py);
    const actualKb = await kbDom(next);
    console.log("T-25 RUN A kanban compared " + JSON.stringify({
      sub: expectedKb.sub,
      boards: expectedKb.select.options.length,
      lanes: expectedKb.lanes.map((l) => l.status),
    }));
    expect(actualKb).toEqual(expectedKb);
    expect(actualKb.lanes.length).toBeGreaterThan(0);
    expect(errors).toEqual([]);

    // Board switching must behave identically: the only option is demo, but a
    // change event still re-renders on both sides without touching data.
    for (const page of [py, next]) {
      await page.selectOption("select#kb-board", "demo");
    }
    expect(await kbDom(next)).toEqual(await kbDom(py));
    expect(errors).toEqual([]);
  } finally {
    oracle.child.kill("SIGTERM");
    await Promise.race([
      new Promise<void>((ok) => oracle.child.once("exit", () => ok())),
      new Promise<void>((ok) => setTimeout(ok, 2000)),
    ]);
    if (oracle.child.exitCode === null) oracle.child.kill("SIGKILL");
  }
});
