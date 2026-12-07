// Legacy port: tests/check_repo_branch.js (T-26 Run H, LLMTELEMET-297).
// #101 part 2: Repo & branch cost panel, mounted for real (react-dom + jsdom)
// from components/usage-cost/UsagePanels.tsx fed by the same fixture the legacy
// check booted (examples/reports/analytics-data.json, profile "work").
// Legacy assertions: 11. Ported: 11. Skipped: 0.
// Mapping: #repocard -> [data-panel="repo-branch"]; "#repolist > div" visible rows ->
// repo rows + branch rows whose list is not hidden; renderRepoBranch({repos:[]}) ->
// deriveRepoBranch({repos:[]}) rendered; #repoempty -> [data-repo-empty].
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import UsagePanels from "../../components/usage-cost/UsagePanels";
import { derivePanels, deriveRepoBranch } from "../../lib/usage-cost/panels";
import type { UsageSnapshot } from "../../lib/usage-cost/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
const analytics = JSON.parse(readFileSync(join(repoRoot, "examples/reports/analytics-data.json"), "utf8"));
const model = derivePanels({ analytics } as UsageSnapshot, { profile: "work" });

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const mount = (m = model) => act(() => root.render(createElement(UsagePanels, { model: m })));
const card = () => host.querySelector('[data-panel="repo-branch"]')!;
/** The rows a user sees: every repo row, plus branch rows of expanded repos. */
const visibleRows = () =>
  [...card().querySelectorAll<HTMLElement>(".up-repo-row")].filter(
    (r) => !r.closest<HTMLElement>(".up-branch-list")?.hidden,
  );
const name = (r: Element) => r.querySelector(".up-name")!.textContent!.trim();

describe("check_repo_branch.js — Repo & branch panel", () => {
  it("the Repo & branch card markup exists", () => {
    mount();
    expect(card()).not.toBeNull();
  });
  it("rows, order, expand/collapse", () => {
    mount();
    const rows = visibleRows();
    expect(rows.length, "the 3 fixture repos each render exactly one collapsed row initially").toBe(3);
    const names = rows.map(name);
    expect(names[0], "the highest-cost repo (sample-app, $12.40) renders first").toBe("sample-app");
    expect(names[names.length - 1], "Unattributed always renders last").toBe("Unattributed");
    const first = card().querySelector<HTMLElement>('[data-repokey="sample-app"]');
    expect(first, "the sample-app row carries its own repo key").not.toBeNull();
    act(() => first!.querySelector("button")!.click());
    const after = visibleRows();
    expect(after.length, "expanding sample-app reveals exactly its 3 real branch rows").toBe(3 + 3);
    const branchNames = after.slice(1, 4).map(name);
    expect(branchNames.includes("main") && branchNames.includes("feature/checkout"),
      "the expanded rows are the REAL branch names").toBe(true);
    expect(branchNames[branchNames.length - 1], "within a repo, Unattributed branch also sorts last").toBe("Unattributed");
    act(() => card().querySelector<HTMLElement>('[data-repokey="sample-app"] button')!.click());
    expect(visibleRows().length, "clicking the same repo row again collapses its branches back").toBe(3);
  });
  it("empty repos array renders the empty state, never a crash; list cleared", () => {
    mount({ ...model, repos: deriveRepoBranch({ repos: [] }) });
    expect(card().querySelector("[data-repo-empty]")).not.toBeNull();
    expect(card().querySelectorAll(".up-repo-row").length).toBe(0);
  });
});
