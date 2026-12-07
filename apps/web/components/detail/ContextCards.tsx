// T-25 RUN A: context & compaction card, ported line by line from views.js
// renderContext (3004-3045), charts.js ctxSpark (350-366) and the #ctxcard
// markup in dashboard.html. Order, text and class names follow the legacy
// output exactly: reasoning share, then cooldowns, then per-session context
// growth. The whole card renders nothing when all three lists are empty, as
// legacy sets card.hidden. Compaction markers use the --z-ok / --z-bad
// tokens that ctxSpark takes from Z.ok / Z.bad.
import type { CtxModel } from "../../lib/detail/derive";

const ROW_BORDER = { borderBottom: "1px solid var(--border)" } as const;
const EMPTY_CLS = "muted text-[length:var(--fs-xs)] py-1";

/** views.js:3010 — the card is hidden only when every list is empty. */
export function ctxHasData(ctx: CtxModel | null | undefined): boolean {
  return !!ctx && (ctx.sessions.length > 0 || ctx.reasoning.length > 0 || ctx.cooldowns.length > 0);
}

export default function ContextCards({ ctx }: { ctx: CtxModel }) {
  if (!ctxHasData(ctx)) return null;
  return (
    <div id="ctxcard">
      <div className="grid-2 mb-3">
        <div>
          <div className="muted text-[length:var(--fs-xs)] mb-1">
            Reasoning share of output tokens, by model
          </div>
          <div id="ctxreasoning">
            {ctx.reasoning.length ? (
              ctx.reasoning.map((r, i) => (
                <div
                  key={`${r.model}-${i}`}
                  className="flex items-center gap-2 text-[length:var(--fs-xs)] py-1"
                  style={ROW_BORDER}
                  data-ctx-model={r.model}
                >
                  <span className="font-semibold flex-1 truncate">{r.model}</span>
                  <span className="muted">{`${r.reasoning.toLocaleString()} tok`}</span>
                  <span style={{ minWidth: "3.5rem", textAlign: "right" }}>
                    {`${(r.share * 100).toFixed(1)}%`}
                  </span>
                </div>
              ))
            ) : (
              <div className={EMPTY_CLS}>No reasoning tokens in range.</div>
            )}
          </div>
        </div>
        <div>
          <div className="muted text-[length:var(--fs-xs)] mb-1" id="ctxcooldownlbl">
            Under compaction-failure cooldown right now
          </div>
          <div id="ctxcooldowns">
            {ctx.cooldowns.length ? (
              ctx.cooldowns.map((c, i) => (
                <div key={`${c.title}-${i}`} className="text-[length:var(--fs-xs)] py-1" style={ROW_BORDER}>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold truncate flex-1">{c.title}</span>
                  </div>
                  <div className="muted truncate" title={c.errorHead}>
                    {c.errorHead}
                  </div>
                </div>
              ))
            ) : (
              <div className={EMPTY_CLS}>No sessions currently in a compaction-failure cooldown.</div>
            )}
          </div>
        </div>
      </div>
      <div className="muted text-[length:var(--fs-xs)] mb-1">
        Per-session context growth &amp; compaction yield
      </div>
      <div id="ctxsessions">
        {ctx.sessions.length ? (
          ctx.sessions.map((s, i) => (
            <div
              key={`${s.id}-${i}`}
              className="flex items-center gap-3 text-[length:var(--fs-xs)] py-2"
              style={ROW_BORDER}
              data-ctx-session={s.id}
            >
              <span className="font-semibold truncate" style={{ minWidth: "8rem", maxWidth: "12rem" }}>
                {s.id}
              </span>
              {s.spark ? (
                <svg
                  width={s.spark.w}
                  height={s.spark.h}
                  viewBox={`0 0 ${s.spark.w} ${s.spark.h}`}
                  style={{ display: "block" }}
                >
                  <polyline points={s.spark.points} fill="none" stroke="var(--accent)" strokeWidth="1.5" />
                  {s.spark.markers.map((m, j) => (
                    <line
                      key={j}
                      x1={m.x}
                      y1="0"
                      x2={m.x}
                      y2={s.spark!.h}
                      stroke={m.effective ? "var(--z-ok)" : "var(--z-bad)"}
                      strokeWidth="1.5"
                      strokeDasharray="2,2"
                    >
                      <title>{`${m.effective ? "effective" : "ineffective"} compaction: -${m.yieldTok.toLocaleString()} tok`}</title>
                    </line>
                  ))}
                </svg>
              ) : (
                <span className="muted text-[length:var(--fs-xs)]">no data</span>
              )}
              <span className="muted" style={{ minWidth: "5rem" }}>
                {`${s.compactions} compaction${s.compactions === 1 ? "" : "s"}`}
              </span>
              {s.ineffective ? (
                <span style={{ color: "var(--z-bad)" }} title="compactions that recovered under 10% of context">
                  {`${s.ineffective} ineffective`}
                </span>
              ) : null}
            </div>
          ))
        ) : (
          <div className={EMPTY_CLS}>No session context data in range.</div>
        )}
      </div>
    </div>
  );
}
