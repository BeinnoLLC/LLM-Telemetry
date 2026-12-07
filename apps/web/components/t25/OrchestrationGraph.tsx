"use client";

// T-25 RUN A (LLMTELEMET-296): the Orchestration SVG graph, a hand-built SVG
// port of views.js renderOrchestration (3539-3585) with the shared zoom from
// zoom.js attachZoom (LLMTELEMET-279) mirrored on the FlowGraph pattern
// (components/life-flow/FlowGraph.tsx) — wheel-zoom-to-cursor + drag-pan +
// double-click reset + −/+/Fit, with the Python `key:'orch'` persistence
// semantics: the zoom state lives in a module-level store, not on the DOM
// node, so a re-render that rebuilds the <svg> keeps the user's zoom.
//
// Wheel/drag behaviour is unit-tested on the transform attributes (never
// pixels); DOM parity covers the static geometry only.
//
// Every colour is a CSS token (--accent, --c-ok, --muted); provider marks are
// not used on this view (agent nodes, not models). Geometry constants mirror
// views.js:3555-3557 exactly.
import { useEffect, useRef, useState } from "react";

import type { OrchestrationData } from "../../lib/t25/types";

// ORCH_KIND (views.js:3535): label + token per known kind; unknown kinds fall
// back to the raw kind label and the muted token.
const ORCH_KIND: Record<string, [string, string]> = {
  hermes: ["Hermes", "var(--accent)"],
  pi: ["PI", "var(--c-ok)"],
};

const NW = 150, NH = 34, GAP = 22, PAD = 20, W = 640;

interface ZoomState {
  k: number;
  ox: number;
  oy: number;
}

// Python zoom.js keys the state by `key:'orch'` because the render throws the
// old <svg> element away on every live refresh; the Next port keeps the same
// contract with a module-level store instead of a DOM-node cache.
const ZOOM_KEY = "orch";
const zoomStore = new Map<string, ZoomState>();

function clampK(k: number): number {
  return Math.max(0.5, Math.min(8, k));
}

function laneFor(o: OrchestrationData): {
  lane: Record<string, { x: number; y: number }>;
  h: number;
} {
  const cols: Record<string, typeof o.nodes> = { hermes: [], pi: [], other: [] };
  for (const n of o.nodes) (cols[n.kind] ?? cols.other).push(n);
  const lane: Record<string, { x: number; y: number }> = {};
  const x: Record<string, number> = {
    hermes: PAD,
    other: W / 2 - NW / 2,
    pi: W - PAD - NW,
  };
  for (const k of Object.keys(cols)) {
    cols[k].forEach((n, i) => {
      lane[n.id] = { x: x[k], y: PAD + i * (NH + GAP) };
    });
  }
  const h = PAD * 2 + Math.max(1, ...Object.values(cols).map((c) => c.length)) * (NH + GAP) - GAP;
  return { lane, h };
}

export default function OrchestrationGraph({ data }: { data: OrchestrationData }) {
  const nodes = data.nodes ?? [];
  const edges = data.edges ?? [];
  const svgRef = useRef<SVGSVGElement | null>(null);
  // The zoom transform is state the user owns; the store carries it across
  // re-renders exactly like zoom.js carries it across the wholesale re-render.
  const [zoom, setZoomState] = useState<ZoomState>(
    () => zoomStore.get(ZOOM_KEY) ?? { k: 1, ox: 0, oy: 0 },
  );
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const hRef = useRef(0);

  function commit(next: ZoomState): void {
    zoomStore.set(ZOOM_KEY, next);
    setZoomState(next);
  }

  // Geometry is recomputed on every render (the lane map is cheap); zoom
  // applies as a content transform on top of the fixed fitted viewBox, the
  // FlowGraph precedent (its zoom never rewrites viewBox either).
  const { lane, h } = laneFor(data);
  hRef.current = h;

  // Wheel (non-passive, cancels page scroll), drag-pan and dblclick-reset are
  // attached natively so preventDefault works and listeners never stack up
  // (zoom.js:164-215, mirroring the FlowGraph wiring).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    function viewOf(): { x: number; y: number; w: number; h: number } {
      const s = zoomRef.current;
      const w = W / s.k;
      const hh = hRef.current / s.k;
      const cx = W / 2 + s.ox;
      const cy = hRef.current / 2 + s.oy;
      return { x: cx - w / 2, y: cy - hh / 2, w, h: hh };
    }
    function zoomAt(clientX: number, clientY: number, factor: number): void {
      const s = zoomRef.current;
      const rect = svg!.getBoundingClientRect();
      const relx = rect.width ? (clientX - rect.left) / rect.width : 0.5;
      const rely = rect.height ? (clientY - rect.top) / rect.height : 0.5;
      const v = viewOf();
      const px = v.x + relx * v.w;
      const py = v.y + rely * v.h;
      const nk = clampK(s.k * factor);
      const f = s.k / nk;
      const cx = W / 2 + s.ox;
      const cy = hRef.current / 2 + s.oy;
      commit({
        k: nk,
        ox: px + (cx - px) * f - W / 2,
        oy: py + (cy - py) * f - hRef.current / 2,
      });
    }
    function fitView(): void {
      commit({ k: 1, ox: 0, oy: 0 });
    }
    const onWheel = (ev: WheelEvent): void => {
      ev.preventDefault();
      const factor = Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : 0.0035));
      zoomAt(ev.clientX, ev.clientY, factor);
    };
    const active = new Map<number, { x: number; y: number }>();
    let panStart: { s: ZoomState; p: { x: number; y: number } } | null = null;
    const onDown = (ev: PointerEvent): void => {
      if (ev.button != null && ev.button !== 0) return;
      active.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (active.size === 1) panStart = { s: { ...zoomRef.current }, p: { x: ev.clientX, y: ev.clientY } };
    };
    const onMove = (ev: PointerEvent): void => {
      if (!active.has(ev.pointerId) || !panStart) return;
      if (!Number.isFinite(ev.clientX) || !Number.isFinite(ev.clientY)) return;
      active.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      const rect = svg!.getBoundingClientRect();
      const bw = rect.width || 1;
      const bh = rect.height || 1;
      const s0 = panStart.s;
      const w = W / s0.k;
      const hh = hRef.current / s0.k;
      commit({
        ...s0,
        ox: s0.ox - (ev.clientX - panStart.p.x) / bw * w,
        oy: s0.oy - (ev.clientY - panStart.p.y) / bh * hh,
      });
    };
    const onUp = (ev: PointerEvent): void => {
      active.delete(ev.pointerId);
      if (active.size === 0) panStart = null;
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    svg.addEventListener("pointerdown", onDown);
    svg.addEventListener("pointermove", onMove);
    svg.addEventListener("pointerup", onUp);
    svg.addEventListener("pointercancel", onUp);
    svg.addEventListener("pointerleave", onUp);
    const onDbl = (): void => fitView();
    svg.addEventListener("dblclick", onDbl);
    return () => {
      svg.removeEventListener("wheel", onWheel);
      svg.removeEventListener("pointerdown", onDown);
      svg.removeEventListener("pointermove", onMove);
      svg.removeEventListener("pointerup", onUp);
      svg.removeEventListener("pointercancel", onUp);
      svg.removeEventListener("pointerleave", onUp);
      svg.removeEventListener("dblclick", onDbl);
    };
    // The listener closure reads zoom/h through refs; geometry only changes
    // with `data`, which also re-runs laneFor above.
  }, [data]);

  if (!edges.length) {
    // Empty state, verbatim from views.js:3547.
    return (
      <div className="card orch-empty muted">
        No orchestration detected yet — Hermes↔PI triggers appear here once agents start handing work to each other.
      </div>
    );
  }

  const maxc = Math.max(1, ...edges.map((e) => e.count));
  // Occurrence counter per from|to|type keeps keys unique and stable on reorder.
  const seen = new Map<string, number>();
  const paths = edges.map((e) => {
    const id = `${e.from}|${e.to}|${e.type}`;
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    const a = lane[e.from];
    const b = lane[e.to];
    if (!a || !b) return null;
    const right = b.x >= a.x;
    const x1 = a.x + (right ? NW : 0);
    const y1 = a.y + NH / 2;
    const x2 = b.x + (right ? 0 : NW);
    const y2 = b.y + NH / 2;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const w = 1 + 3 * e.count / maxc;
    return (
      <g key={n ? `${id}#${n}` : id}>
        <path
          className="orch-edge"
          d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`}
          strokeWidth={w.toFixed(1)}
          markerEnd="url(#orch-arrow)"
        >
          <title>{`${e.from} → ${e.to}: ${e.type} ×${e.count}`}</title>
        </path>
        <text x={mx} y={my - 4} className="orch-lbl" textAnchor="middle">
          <tspan>{`${e.type} ×${e.count}`}</tspan>
        </text>
      </g>
    );
  });

  const boxes = nodes.map((n) => {
    const p = lane[n.id];
    if (!p) return null;
    const [lab, c] = ORCH_KIND[n.kind] ?? [n.kind, "var(--muted)"];
    const name = n.name.length > 18 ? n.name.slice(0, 17) + "…" : n.name;
    return (
      <g key={n.id} className="orch-node">
        <rect x={p.x} y={p.y} width={NW} height={NH} rx="6" style={{ stroke: c }} />
        <text x={p.x + 8} y={p.y + NH / 2 + 4} className="orch-name">
          <tspan>{name}</tspan>
        </text>
        <text x={p.x + NW - 8} y={p.y + NH / 2 + 4} className="orch-kind" textAnchor="end" style={{ fill: c }}>
          <tspan>{lab}</tspan>
        </text>
      </g>
    );
  });

  // The fitted viewBox never changes with zoom (FlowGraph precedent); the
  // visible window is applied as a content transform derived from the zoom
  // state, so a pristine zoom renders no offset at all.
  const s = zoom;
  const w = W / s.k;
  const vh = h / s.k;
  const vx = W / 2 + s.ox - w / 2;
  const vy = h / 2 + s.oy - vh / 2;
  const transform = s.k === 1 && !s.ox && !s.oy
    ? undefined
    : `translate(${(-vx).toFixed(1)} ${(-vy).toFixed(1)}) scale(${s.k.toFixed(3)})`;

  return (
    <div className="card orch-card">
      <svg
        ref={svgRef}
        className="orch-svg"
        viewBox={`0 0 ${W} ${h}`}
        role="img"
        aria-label="Agent orchestration graph"
      >
        <defs>
          <marker id="orch-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0,0L10,5L0,10z" className="orch-head" />
          </marker>
        </defs>
        <g className="orch-zoom" transform={transform}>
          {paths}
          {boxes}
        </g>
      </svg>
      {/* zoom.js attachZoom controls (−, +, Fit) — same labels, aria-labels and
          order the Python build injects into the card. */}
      <div className="zoomctl">
        <button type="button" aria-label="Zoom out" title="Zoom out"
          onClick={() => setZoomBy(1 / 1.4)}>−</button>
        <button type="button" aria-label="Zoom in" title="Zoom in"
          onClick={() => setZoomBy(1.4)}>+</button>
        <button type="button" aria-label="Reset pan/zoom to fit" title="Reset pan/zoom to fit"
          onClick={() => commit({ k: 1, ox: 0, oy: 0 })}>Fit</button>
      </div>
    </div>
  );

  function setZoomBy(factor: number): void {
    const next = { ...zoomRef.current, k: clampK(zoomRef.current.k * factor) };
    commit(next);
  }
}
