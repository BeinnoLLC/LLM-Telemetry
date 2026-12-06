// T-25 RUN A (LLMTELEMET-296): DOM contract for the Orchestration graph.
// Geometry, truncation, edge weights and the zoom transform attributes are
// asserted as DOM attributes — never pixels (the plan's zoom test rule).
// The fixture is the repo's real sample analytics artifact; its orchestration
// `last` epoch 1790000000 is unused by the renderer and must stay untouched.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import OrchestrationGraph from "../../components/t25/OrchestrationGraph";
import type { OrchestrationData } from "../../lib/t25/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const repoRoot = dirname(dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url))))));
const sample = (JSON.parse(
  readFileSync(join(repoRoot, "examples/reports/analytics-data.json"), "utf8"),
) as { orchestration: OrchestrationData }).orchestration;

let host: HTMLDivElement;
let root: Root;

function mount(data: OrchestrationData): void {
  act(() => {
    root.render(createElement(OrchestrationGraph, { data }));
  });
}

function svg(): SVGSVGElement {
  const hit = host.querySelector<SVGSVGElement>("svg.orch-svg");
  if (!hit) throw new Error("orch svg missing");
  return hit;
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("OrchestrationGraph", () => {
  it("renders the verbatim empty card when no edges exist", () => {
    mount({ nodes: [{ id: "a", name: "only-node", kind: "hermes" }], edges: [] });
    expect(host.textContent).toBe(
      "No orchestration detected yet — Hermes↔PI triggers appear here once agents start handing work to each other.",
    );
    expect(host.querySelector("svg")).toBeNull();
  });

  it("draws the sample graph with Python geometry and a11y contract", () => {
    mount(sample);
    const svgEl = svg();
    expect(svgEl.getAttribute("role")).toBe("img");
    expect(svgEl.getAttribute("aria-label")).toBe("Agent orchestration graph");
    // 2 single-agent columns → H = 40 + 56 − 22 = 74 high (views.js:3558).
    expect(svgEl.getAttribute("viewBox")).toBe("0 0 640 74");
    // One edge: cubic path, marker arrow, weight 1 + 3*count/maxc.
    const edge = svgEl.querySelector("path.orch-edge");
    expect(edge?.getAttribute("d")).toBe("M170,37 C320,37 320,37 470,37");
    expect(edge?.getAttribute("stroke-width")).toBe("4.0");
    expect(edge?.getAttribute("marker-end")).toBe("url(#orch-arrow)");
    expect(edge?.querySelector("title")?.textContent)
      .toBe("hermes:root → pi:agent-pv: hermes_pi_trigger ×3");
    expect(svgEl.querySelector("text.orch-lbl tspan")?.textContent)
      .toBe("hermes_pi_trigger ×3");
    // Nodes: hermes left (--accent), pi right (--c-ok); label colour tokens.
    const rects = [...svgEl.querySelectorAll("g.orch-node rect")];
    expect(rects.map((r) => r.getAttribute("x"))).toEqual(["20", "470"]);
    expect(rects.map((r) => r.getAttribute("width"))).toEqual(["150", "150"]);
    expect(rects.map((r) => r.getAttribute("style"))).toEqual([
      "stroke: var(--accent);", "stroke: var(--c-ok);",
    ]);
    const names = [...svgEl.querySelectorAll("text.orch-name tspan")].map((t) => t.textContent);
    expect(names).toEqual(["root", "agent-pv"]);
    const kinds = [...svgEl.querySelectorAll("text.orch-kind tspan")].map((t) => t.textContent);
    expect(kinds).toEqual(["Hermes", "PI"]);
    // Unknown kinds fall back to the raw label + muted token.
    mount({
      nodes: [{ id: "h", name: "h", kind: "hermes" }, { id: "x", name: "x", kind: "cron" }],
      edges: [{ from: "h", to: "x", type: "tick", count: 2 }],
    });
    expect(svg().querySelector("g.orch-node rect")?.getAttribute("style")).toBe("stroke: var(--accent);");
    expect([...svg().querySelectorAll("text.orch-kind tspan")].map((t) => t.textContent))
      .toEqual(["Hermes", "cron"]);
    expect([...svg().querySelectorAll("g.orch-node rect")].map((r) => r.getAttribute("style")))
      .toEqual(["stroke: var(--accent);", "stroke: var(--muted);"]);
    expect([...svg().querySelectorAll("g.orch-node rect")][1]?.getAttribute("x")).toBe("245");
  });

  it("truncates agent names longer than 18 chars with an ellipsis", () => {
    mount({
      nodes: [{ id: "h", name: "hermes-orchestrator-long", kind: "hermes" }, { id: "p", name: "pi", kind: "pi" }],
      edges: [{ from: "h", to: "p", type: "trigger", count: 1 }],
    });
    const names = [...svg().querySelectorAll("text.orch-name tspan")].map((t) => t.textContent);
    expect(names[0]).toBe("hermes-orchestrat…"); // 17 chars + …
    expect(names[1]).toBe("pi");
  });

  it("zooms on wheel anchored at the cursor and persists across re-renders", () => {
    mount(sample);
    // jsdom has no WheelEvent constructor; build the event manually with the
    // wheel payload the handler reads (deltaY, client coords, cancelable).
    const wheel = (deltaY: number): void => {
      const ev = new Event("wheel", { cancelable: true });
      Object.defineProperty(ev, "deltaY", { value: deltaY });
      Object.defineProperty(ev, "clientX", { value: 100 });
      Object.defineProperty(ev, "clientY", { value: 100 });
      act(() => {
        svg().dispatchEvent(ev);
      });
    };
    wheel(-100); // factor exp(0.35) ≈ 1.419 around the cursor
    const g = svg().querySelector("g.orch-zoom");
    expect(g?.getAttribute("transform")).toBe("translate(-94.5 -10.9) scale(1.419)");
    // A wholesale re-render (Python throws the old <svg> away) keeps the zoom.
    act(() => {
      root.render(createElement(OrchestrationGraph, { data: sample }));
    });
    expect(svg().querySelector("g.orch-zoom")?.getAttribute("transform"))
      .toBe(g?.getAttribute("transform"));
    // Double-click resets to the fitted view (pristine = no transform attr).
    act(() => {
      svg().dispatchEvent(new Event("dblclick"));
    });
    expect(svg().querySelector("g.orch-zoom")?.getAttribute("transform")).toBeNull();
  });

  it("pans on drag and resets with the −/+/Fit controls", () => {
    mount(sample);
    // PointerEvents are not constructible in jsdom either; MouseEvents named
    // pointerdown/move/up carry the client coords the pan handler reads.
    act(() => {
      svg().dispatchEvent(new Event("dblclick")); // ensure a fitted start
    });
    expect(svg().querySelector("g.orch-zoom")?.getAttribute("transform")).toBeNull();
    act(() => {
      svg().dispatchEvent(new MouseEvent("pointerdown", { clientX: 10, clientY: 10 }));
      svg().dispatchEvent(new MouseEvent("pointermove", { clientX: 50, clientY: 20 }));
      svg().dispatchEvent(new MouseEvent("pointerup", {}));
    });
    // Pan offset applied as part of the content transform (jsdom rect is 0×0,
    // so the divisor falls back to 1 and the offset is the raw delta * size).
    expect(svg().querySelector("g.orch-zoom")?.getAttribute("transform"))
      .toBe("translate(25600.0 740.0) scale(1.000)");

    act(() => {
      (host.querySelector('[aria-label="Zoom in"]') as HTMLButtonElement)?.click();
    });
    // Zoom buttons scale around the svg centre; the pan offset survives.
    expect(svg().querySelector("g.orch-zoom")?.getAttribute("transform"))
      .toBe("translate(25508.6 729.4) scale(1.400)");
    act(() => {
      (host.querySelector('[aria-label="Zoom out"]') as HTMLButtonElement)?.click();
      (host.querySelector('[aria-label="Zoom out"]') as HTMLButtonElement)?.click();
    });
    expect(svg().querySelector("g.orch-zoom")?.getAttribute("transform"))
      .toBe("translate(25600.0 740.0) scale(1.000)");
    act(() => {
      (host.querySelector('[aria-label="Zoom in"]') as HTMLButtonElement)?.click();
      (host.querySelector('[aria-label="Reset pan/zoom to fit"]') as HTMLButtonElement)?.click();
    });
    expect(svg().querySelector("g.orch-zoom")?.getAttribute("transform")).toBeNull();
  });
});
