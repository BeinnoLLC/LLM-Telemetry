// T-25 RUN A (LLMTELEMET-296): pure layout for the Orchestration view,
// ported line-by-line from the legacy renderer views.js:3539-3586. Same
// three-lane geometry (hermes / other / pi), same constants, same edge
// geometry — the numbers must not drift or the Next page will draw a
// different graph than the Python one.
import {
  ORCH_KIND,
  type OrchLayout,
  type OrchNode,
  type Orchestration,
} from "./types";

// Layout constants — verbatim from views.js:3545-3546.
const NW = 150;
const NH = 34;
const GAP = 22;
const PAD = 20;
const W = 640;

const LANE_X: Record<string, number> = {
  hermes: PAD,
  other: W / 2 - NW / 2,
  pi: W - PAD - NW,
};

const edge = (e: { from: string; to: string; type: string; count: number }) => e;

export function orchLayout(data: Orchestration): OrchLayout {
  const nodes = data.nodes || [];
  const edges = data.edges || [];

  // views.js:3544: three fixed lanes; an unknown kind lands in 'other'.
  const cols: Record<string, OrchNode[]> = { hermes: [], pi: [], other: [] };
  for (const n of nodes) (cols[n.kind] ?? cols.other).push(n);

  const lane: Record<string, { x: number; y: number }> = {};
  for (const k of Object.keys(cols)) {
    cols[k].forEach((n, i) => {
      lane[n.id] = { x: LANE_X[k], y: PAD + i * (NH + GAP) };
    });
  }

  // views.js:3548.
  const maxRows = Math.max(1, ...Object.values(cols).map((c) => c.length));
  const h = PAD * 2 + maxRows * (NH + GAP) - GAP;

  // views.js:3549.
  const maxc = Math.max(1, ...edges.map((e) => e.count));

  // Edge paths: cubic bezier with control points at the horizontal midpoint
  // (views.js:3550-3556), stroke width 1 + 3*count/maxc, arrow marker and a
  // `type ×count` label at the midpoint.
  const paths: OrchLayout["paths"] = [];
  for (const e of edges.map(edge)) {
    const a = lane[e.from];
    const b = lane[e.to];
    if (!a || !b) continue;
    const right = b.x >= a.x;
    const x1 = a.x + (right ? NW : 0);
    const y1 = a.y + NH / 2;
    const x2 = b.x + (right ? 0 : NW);
    const y2 = b.y + NH / 2;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const d = `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
    const width = 1 + (3 * e.count) / maxc;
    paths.push({ d, width, from: e.from, to: e.to, type: e.type, count: e.count, mx, my });
  }

  const laneNodes: OrchLayout["laneNodes"] = nodes
    .filter((n) => lane[n.id])
    .map((n) => {
      const p = lane[n.id];
      const [label, fallback] = ORCH_KIND[n.kind] ?? [n.kind, "var(--muted)"];
      return { node: n, x: p.x, y: p.y, label, colour: fallback };
    });

  return { w: W, h, laneNodes, paths, maxc };
}

/** Legacy constants exported for the component + tests (views.js:3545-3546). */
export const ORCH_GEO = { NW, NH, GAP, PAD, W };

/** Legacy header line (views.js:3542). */
export function orchSub(data: Orchestration): string {
  const nodes = data.nodes || [];
  const edges = data.edges || [];
  return edges.length ? `${edges.length} trigger paths \u00b7 ${nodes.length} agents` : "";
}

/** Legacy empty-state copy (views.js:3543). */
export const ORCH_EMPTY =
  "No orchestration detected yet \u2014 Hermes\u2194PI triggers appear here once agents start handing work to each other.";

/** Legacy name truncation for node boxes (views.js:3570). */
export function orchName(name: string): string {
  return name.length > 18 ? name.slice(0, 17) + "\u2026" : name;
}
