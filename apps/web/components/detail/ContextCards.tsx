// T-25 RUN A: context & compaction cards, ported from views.js
// renderContext (3004-3045). Series → polyline via derive.ts ctxSpark
// geometry; empty lists keep the legacy "no data" wording and the share bar
// follows the exact legacy markup (ctxbar wrapper + inner <i>).
import type { CtxModel } from "../../lib/detail/derive";

export default function ContextCards({ ctx }: { ctx: CtxModel }) {
  return (
    <div className="ctxgrid">
      <div className="ctxcard" id="ctxsessions">
        <h4>Context series</h4>
        {!ctx.sessions.length ? (
          <p className="muted">no data</p>
        ) : (
          ctx.sessions.map((row) => (
            <div key={row.id} className="ctxrow" data-ctx-session={row.id}>
              {row.spark ? (
                <svg
                  className="ctxspark"
                  style={{ display: "block" }}
                  width={row.spark.w}
                  height={row.spark.h}
                  viewBox={`0 0 ${row.spark.w} ${row.spark.h}`}
                  aria-label={`Context tokens for ${row.id}`}
                >
                  <polyline
                    points={row.spark.points}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="1.5"
                  />
                  {row.spark.markers.map((m, i) => (
                    <line
                      key={i}
                      x1={m.x}
                      x2={m.x}
                      y1="0"
                      y2={row.spark!.h}
                      strokeDasharray="2 2"
                      stroke="currentColor"
                      data-ctx-yield={m.yieldTok}
                    >
                      <title>
                        {m.effective ? "effective" : "ineffective"} compaction: -{m.yieldTok} tok
                      </title>
                    </line>
                  ))}
                </svg>
              ) : (
                <span className="muted ctxnospark">no data</span>
              )}
              <span className="muted ctxmeta">
                {row.id} · {row.compactions} compaction{row.compactions === 1 ? "" : "s"}
                {row.ineffective ? ` · ${row.ineffective} ineffective` : ""}
              </span>
            </div>
          ))
        )}
      </div>
      <div className="ctxcard" id="ctxreasoning">
        <h4>Reasoning tokens by model</h4>
        {!ctx.reasoning.length ? (
          <p className="muted">no data</p>
        ) : (
          ctx.reasoning.map((row) => (
            <div key={row.model} className="ctxrow" data-ctx-model={row.model}>
              <span>{row.model}</span>
              <span className="muted">
                {row.reasoning.toLocaleString()} reasoning / {row.output.toLocaleString()} out
              </span>
              <span className="ctxbar">
                <i style={{ width: `${Math.min(100, Math.max(2, Math.round(row.share * 100)))}%` }} />
              </span>
              <span className="muted">{Math.round(row.share * 100)}%</span>
            </div>
          ))
        )}
      </div>
      <div className="ctxcard" id="ctxcooldowns">
        <h4>Compaction cooldowns</h4>
        {!ctx.cooldowns.length ? (
          <p className="muted">no data</p>
        ) : (
          ctx.cooldowns.map((row) => (
            <div key={row.title} className="ctxrow ctxcooldown" data-ctx-cooldown={row.title}>
              <span>{row.title}</span>
              <span className="muted">{row.errorHead}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
