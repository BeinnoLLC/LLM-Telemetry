// T-25 RUN A (LLMTELEMET-296): DOM readers shared by the Python/Next
// Orchestration parity spec. Readers return normalized *rendered* text or SVG
// attributes; the strict comparison lives in the spec. Identical readers run
// against both pages — only the url differs.
import type { Page } from "@playwright/test";

export function norm(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

/** The whole Orchestration view as normalized text (sub line + card body). */
export async function orchDom(page: Page): Promise<{
  sub: string;
  body: string;
  empty: string | null;
  svg: {
    viewBox: string | null;
    role: string | null;
    ariaLabel: string | null;
    edgeWidths: string[];
    edgeTitles: string[];
    labels: string[];
    nodeRects: Array<{ x: string | null; y: string | null; w: string | null; h: string | null; style: string | null }>;
    nodeNames: string[];
    nodeKinds: Array<{ text: string; style: string | null }>;
  };
}> {
  return page.evaluate(() => {
    const t = (el: Element | null | undefined): string =>
      (el?.textContent ?? "").replace(/\s+/g, " ").trim();
    const view = document.querySelector("#orchview");
    const svg = view?.querySelector("svg.orch-svg");
    const norm = (v: string | null | undefined): string =>
      (v ?? "").replace(/\s+/g, " ").trim();
    return {
      sub: t(document.querySelector("#orchsub")),
      body: norm(view?.textContent),
      empty: view?.querySelector(".orch-empty")?.textContent?.replace(/\s+/g, " ").trim() ?? null,
      svg: {
        viewBox: svg?.getAttribute("viewBox") ?? null,
        role: svg?.getAttribute("role") ?? null,
        ariaLabel: svg?.getAttribute("aria-label") ?? null,
        edgeWidths: [...(view?.querySelectorAll("path.orch-edge") ?? [])]
          .map((p) => p.getAttribute("stroke-width") ?? ""),
        edgeTitles: [...(view?.querySelectorAll("path.orch-edge") ?? [])]
          .map((p) => t(p.querySelector("title"))),
        labels: [...(view?.querySelectorAll("text.orch-lbl tspan") ?? [])].map(t),
        nodeRects: [...(view?.querySelectorAll("g.orch-node rect") ?? [])].map((r) => ({
          x: r.getAttribute("x"), y: r.getAttribute("y"),
          w: r.getAttribute("width"), h: r.getAttribute("height"),
          style: (r.getAttribute("style") ?? "").replace(/\s/g, ""),
        })),
        nodeNames: [...(view?.querySelectorAll("text.orch-name tspan") ?? [])].map(t),
        nodeKinds: [...(view?.querySelectorAll("text.orch-kind tspan") ?? [])].map((k) => ({
          text: t(k),
          style: ((k.closest("text") as SVGElement | null)?.getAttribute("style") ?? "")
            .replace(/\s/g, ""),
        })),
      },
    };
  });
}
