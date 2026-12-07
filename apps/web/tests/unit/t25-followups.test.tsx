// T-25 follow-ups (LLMTELEMET-296): regression tests for the Orchestration
// graph dblclick listener leak, colliding edge keys, the TPS name pins and the
// Detail CSV formula-prefix behaviour (legacy tblCsv does not escape them).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import OrchestrationGraph from "../../components/t25/OrchestrationGraph";
import { csvLines } from "../../components/detail/ModelTable";
import { TPS_NAME_PINS } from "../../lib/settings/power";
import type { OrchestrationData } from "../../lib/t25/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const repoRoot = dirname(dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url))))));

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
  vi.restoreAllMocks();
});

const graph = (count: number): OrchestrationData => ({
  nodes: [
    { id: "hermes:root", name: "root", kind: "hermes" },
    { id: "pi:agent", name: "agent", kind: "pi" },
  ],
  edges: [{ from: "hermes:root", to: "pi:agent", type: "hermes_pi_trigger", count }],
} as OrchestrationData);

describe("OrchestrationGraph listeners", () => {
  it("removes the dblclick listener it added when data changes and on unmount", () => {
    const live = new Set<EventListenerOrEventListenerObject>();
    const add = EventTarget.prototype.addEventListener;
    const remove = EventTarget.prototype.removeEventListener;
    vi.spyOn(EventTarget.prototype, "addEventListener").mockImplementation(
      function (this: EventTarget, type, fn, opts) {
        if (type === "dblclick" && fn) live.add(fn);
        return add.call(this, type, fn, opts);
      },
    );
    vi.spyOn(EventTarget.prototype, "removeEventListener").mockImplementation(
      function (this: EventTarget, type, fn, opts) {
        if (type === "dblclick" && fn) live.delete(fn);
        return remove.call(this, type, fn, opts);
      },
    );
    act(() => root.render(createElement(OrchestrationGraph, { data: graph(1) })));
    expect(live.size).toBe(1);
    act(() => root.render(createElement(OrchestrationGraph, { data: graph(2) })));
    act(() => root.render(createElement(OrchestrationGraph, { data: graph(3) })));
    expect(live.size).toBe(1);
    act(() => root.unmount());
    expect(live.size).toBe(0);
    root = createRoot(host);
  });
});

describe("OrchestrationGraph edge keys", () => {
  it("renders edges whose from-to-type strings collide without duplicate-key warnings", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const data = {
      nodes: [
        { id: "a-b", name: "ab", kind: "hermes" },
        { id: "c", name: "c", kind: "pi" },
        { id: "a", name: "a", kind: "hermes" },
        { id: "b-c", name: "bc", kind: "pi" },
      ],
      edges: [
        { from: "a-b", to: "c", type: "t", count: 1 },
        { from: "a", to: "b-c", type: "t", count: 2 },
      ],
    } as OrchestrationData;
    act(() => root.render(createElement(OrchestrationGraph, { data })));
    expect(host.querySelectorAll("path.orch-edge")).toHaveLength(2);
    const keyWarnings = err.mock.calls.filter((c) => String(c[0]).includes("same key"));
    expect(keyWarnings).toEqual([]);
  });
});

describe("power TPS_NAME_PINS", () => {
  it("matches energy.py TPS_NAME_PINS exactly", () => {
    expect(TPS_NAME_PINS).toEqual({ "ornith:latest": "9b", "clef:latest": "27b" });
    const py = readFileSync(join(repoRoot, "src/llm_telemetry/energy.py"), "utf8");
    const block = /TPS_NAME_PINS = \{([^}]*)\}/.exec(py)?.[1] ?? "";
    const pairs = Object.fromEntries(
      [...block.matchAll(/"([^"]+)":\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]),
    );
    expect(TPS_NAME_PINS).toEqual(pairs);
  });
});

describe("Detail CSV formula-prefixed cells", () => {
  it("writes cells starting with = + - @ unescaped, like legacy tblCsv", () => {
    expect(csvLines(["m"], [["=1+1"], ["+x"], ["-1"], ["@SUM(A1)"]]))
      .toBe("m\r\n=1+1\r\n+x\r\n-1\r\n@SUM(A1)\r\n");
  });
});
