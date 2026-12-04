"use client";
// T-25 RUN A (LLMTELEMET-296): client graph for the Orchestration view,
// ported from the legacy renderer markup (views.js:3539-3586 — three lanes,
// bezier edges with marker arrows, `type ×count` labels, truncated names)
// plus the shared zoom controls (zoom.js / LLMTELEMET-279): wheel zoom at
// the cursor, drag pan, pinch, double-click reset and +/−/Fit buttons.
import { useMemo } from "react";

import { ORCH_GEO, orchLayout, orchName } from "@/lib/orchestration/derive";
import type { Orchestration } from "@/lib/orchestration/types";
import { useSvgZoom } from "./use-svg-zoom";

const { NW, NH } = ORCH_GEO;

export default function OrchestrationGraph({ data }: { data: Orchestration }) {
  const layout = useMemo(() => orchLayout(data), [data]);
  const zoom = useSvgZoom({ x: 0, y: 0, w: layout.w, h: layout.h });

  return (
    <div className="orch-card card" data-testid="orch-card">
      <div className="orch-zoomrow">
        <div className="zoomctl" role="group" aria-label="Graph zoom controls">
          <button type="button" title="Zoom out" aria-label="Zoom out" onClick={zoom.zoomOut}>
            −
          </button>
          <button type="button" title="Zoom in" aria-label="Zoom in" onClick={zoom.zoomIn}>
            +
          </button>
          <button type="button" title="Reset pan/zoom to fit" onClick={zoom.fit}>
            Fit
          </button>
        </div>
      </div>
      <svg
        ref={zoom.svgRef}
        className="orch-svg"
        viewBox={zoom.viewbox || `0 0 ${layout.w} ${layout.h}`}
        data-testid="orch-svg"
        role="img"
        aria-label="Agent orchestration graph"
      >
        <defs>
          <marker id="orch-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M0,0L10,5L0,10z" className="orch-head" />
          </marker>
        </defs>
        {layout.paths.map((p, i) => (
          <g key={i} className="orch-edgeg" data-testid="orch-edge">
            <path
              className="orch-edge"
              d={p.d}
              strokeWidth={p.width}
              markerEnd="url(#orch-arrow)"
            >
              <title>{`${p.from} \u2192 ${p.to}: ${p.type} \u00d7${p.count}`}</title>
            </path>
            <text className="orch-lbl" x={p.mx} y={p.my - 4} textAnchor="middle">
              <tspan>
                {p.type} ×{p.count}
              </tspan>
            </text>
          </g>
        ))}
        {layout.laneNodes.map((ln) => (
          <g key={ln.node.id} className="orch-node" data-testid="orch-node">
            <rect
              x={ln.x}
              y={ln.y}
              width={NW}
              height={NH}
              rx={6}
              style={{ stroke: ln.colour }}
            />
            <text className="orch-name" x={ln.x + 8} y={ln.y + NH / 2 + 4}>
              <tspan>{orchName(ln.node.name)}</tspan>
            </text>
            <text
              className="orch-kind"
              x={ln.x + NW - 8}
              y={ln.y + NH / 2 + 4}
              textAnchor="end"
              style={{ fill: ln.colour }}
            >
              <tspan>{ln.label}</tspan>
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
