"use client";
// T-25 RUN A (LLMTELEMET-296): React port of the shared SVG-graph zoom
// (zoom.js, LLMTELEMET-279) — wheel zoom anchored at the cursor, drag to
// pan, two-finger pinch, double-click reset and +/−/Fit controls. The zoom
// math (viewOf/zoomAt/pinch) is carried over verbatim; only the DOM
// bookkeeping becomes React state on the <svg> viewBox. Attach the returned
// `svgRef` to the <svg> element.
import { useCallback, useEffect, useRef, useState } from "react";

export interface ZoomState {
  k: number;
  ox: number;
  oy: number;
}

export interface BaseRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const K_MIN = 0.5;
const K_MAX = 8;

const clampK = (k: number) => Math.max(K_MIN, Math.min(K_MAX, k));

export interface ZoomApi {
  /** Attach to the <svg> element the zoom acts on. */
  svgRef: (el: SVGSVGElement | null) => void;
  /** viewBox string for the <svg> ("" while pristine — let the renderer set it). */
  viewbox: string;
  zoomed: boolean;
  zoomIn: () => void;
  zoomOut: () => void;
  fit: () => void;
}

export function useSvgZoom(base: BaseRect | null): ZoomApi {
  const [state, setState] = useState<ZoomState>({ k: 1, ox: 0, oy: 0 });
  const stateRef = useRef(state);
  stateRef.current = state;
  const baseRef = useRef(base);
  baseRef.current = base;
  const svgRef = useRef<SVGSVGElement | null>(null);

  const viewOf = useCallback((s: ZoomState): BaseRect | null => {
    const b = baseRef.current;
    if (!b) return null;
    const w = b.w / s.k;
    const h = b.h / s.k;
    const cx = b.x + b.w / 2 + s.ox;
    const cy = b.y + b.h / 2 + s.oy;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }, []);

  const apply = useCallback(
    (s: ZoomState) => {
      const v = viewOf(s);
      if (!v) return;
      const svg = svgRef.current;
      if (svg) svg.setAttribute("viewBox", `${v.x.toFixed(1)} ${v.y.toFixed(1)} ${v.w.toFixed(1)} ${v.h.toFixed(1)}`);
    },
    [viewOf],
  );

  const zoomAt = useCallback(
    (clientX: number, clientY: number, factor: number) => {
      const b = baseRef.current;
      const svg = svgRef.current;
      if (!b || !svg) return;
      const s = stateRef.current;
      const v = viewOf(s);
      if (!v) return;
      const r = svg.getBoundingClientRect();
      const relx = r.width ? (clientX - r.left) / r.width : 0.5;
      const rely = r.height ? (clientY - r.top) / r.height : 0.5;
      const px = v.x + relx * v.w;
      const py = v.y + rely * v.h;
      const nk = clampK(s.k * factor);
      const f = s.k / nk;
      const cx = b.x + b.w / 2 + s.ox;
      const cy = b.y + b.h / 2 + s.oy;
      const next: ZoomState = {
        k: nk,
        ox: px + (cx - px) * f - (b.x + b.w / 2),
        oy: py + (cy - py) * f - (b.y + b.h / 2),
      };
      stateRef.current = next;
      setState(next);
      apply(next);
    },
    [apply, viewOf],
  );

  const fit = useCallback(() => {
    const next: ZoomState = { k: 1, ox: 0, oy: 0 };
    stateRef.current = next;
    setState(next);
    apply(next);
  }, [apply]);

  const step = useCallback(
    (factor: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const r = svg.getBoundingClientRect();
      zoomAt(r.left + r.width / 2, r.top + r.height / 2, factor);
    },
    [zoomAt],
  );

  // Listeners live for the component's lifetime; pan/pinch state is refs so
  // pointermove handlers need no re-render churn.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const active = new Map<number, { x: number; y: number }>();
    let panStart: { s: ZoomState; p: { x: number; y: number } } | null = null;
    let pinchStart: { s: ZoomState; d: number; cx: number; cy: number } | null = null;

    const onDown = (ev: PointerEvent) => {
      if (ev.button != null && ev.button !== 0) return;
      active.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (active.size === 1) {
        panStart = { s: { ...stateRef.current }, p: { x: ev.clientX, y: ev.clientY } };
      } else if (active.size === 2) {
        const pts = [...active.values()];
        pinchStart = {
          s: { ...stateRef.current },
          d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
          cx: (pts[0].x + pts[1].x) / 2,
          cy: (pts[0].y + pts[1].y) / 2,
        };
        panStart = null;
      }
    };
    const onMove = (ev: PointerEvent) => {
      if (!active.has(ev.pointerId)) return;
      active.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      const b = baseRef.current;
      const r = svg.getBoundingClientRect();
      if (!b) return;
      const bw = r.width || 1;
      const bh = r.height || 1;
      if (active.size === 2 && pinchStart) {
        const pts = [...active.values()];
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
        const factor = d / (pinchStart.d || 1);
        const s0 = pinchStart.s;
        const w0 = b.w / s0.k;
        const h0 = b.h / s0.k;
        const c0x = b.x + b.w / 2 + s0.ox;
        const c0y = b.y + b.h / 2 + s0.oy;
        const px = c0x - w0 / 2 + ((pinchStart.cx - r.left) / bw) * w0;
        const py = c0y - h0 / 2 + ((pinchStart.cy - r.top) / bh) * h0;
        const nk = clampK(s0.k * factor);
        const w = b.w / nk;
        const h = b.h / nk;
        const mx = (pts[0].x + pts[1].x) / 2;
        const my = (pts[0].y + pts[1].y) / 2;
        const next: ZoomState = {
          k: nk,
          ox: px - ((mx - r.left) / bw) * w + w / 2 - (b.x + b.w / 2),
          oy: py - ((my - r.top) / bh) * h + h / 2 - (b.y + b.h / 2),
        };
        stateRef.current = next;
        setState(next);
        apply(next);
      } else if (active.size === 1 && panStart) {
        const s0 = panStart.s;
        const w0 = b.w / s0.k;
        const h0 = b.h / s0.k;
        const next: ZoomState = {
          k: s0.k,
          ox: s0.ox - ((ev.clientX - panStart.p.x) / bw) * w0,
          oy: s0.oy - ((ev.clientY - panStart.p.y) / bh) * h0,
        };
        stateRef.current = next;
        setState(next);
        apply(next);
      }
    };
    const endPointer = (ev: PointerEvent) => {
      active.delete(ev.pointerId);
      if (active.size < 2) pinchStart = null;
      if (active.size === 1) {
        const [p] = active.values();
        panStart = { s: { ...stateRef.current }, p };
      } else if (active.size === 0) panStart = null;
    };
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const factor = Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : 0.0035));
      zoomAt(ev.clientX, ev.clientY, factor);
    };

    svg.addEventListener("pointerdown", onDown);
    svg.addEventListener("pointermove", onMove);
    svg.addEventListener("pointerup", endPointer);
    svg.addEventListener("pointercancel", endPointer);
    svg.addEventListener("pointerleave", endPointer);
    svg.addEventListener("wheel", onWheel, { passive: false });
    svg.addEventListener("dblclick", fit);
    return () => {
      svg.removeEventListener("pointerdown", onDown);
      svg.removeEventListener("pointermove", onMove);
      svg.removeEventListener("pointerup", endPointer);
      svg.removeEventListener("pointercancel", endPointer);
      svg.removeEventListener("pointerleave", endPointer);
      svg.removeEventListener("wheel", onWheel);
      svg.removeEventListener("dblclick", fit);
    };
  }, [apply, fit, zoomAt]);

  const s = stateRef.current;
  const v = viewOf(s);
  const viewbox = v ? `${v.x.toFixed(1)} ${v.y.toFixed(1)} ${v.w.toFixed(1)} ${v.h.toFixed(1)}` : "";
  return {
    svgRef: (el: SVGSVGElement | null) => {
      svgRef.current = el;
    },
    viewbox,
    zoomed: s.k !== 1 || s.ox !== 0 || s.oy !== 0,
    zoomIn: () => step(1.4),
    zoomOut: () => step(1 / 1.4),
    fit,
  };
}
