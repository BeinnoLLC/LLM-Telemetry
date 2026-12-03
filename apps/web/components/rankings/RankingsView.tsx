// T-24: Rankings view port (views.js renderRankings, LST-196/239/243 region).
// Server component mirroring the legacy card: header with the freshness pill,
// segmented window chooser (client radio group), and the top-N table with the
// pinned "Other" row. Unavailable boards say which timer to inspect and why
// the collector failed — never a guessed empty board.
import RankingsSeg from "@/components/rankings/RankingsSeg";
import { RtLogo } from "@/components/router/RouterView";
import { providerOf } from "@/lib/home-board/provider-icons";
import { fmt } from "@/lib/rankings/derive";
import {
  freshness,
  pickWindow,
  rowsOf,
  windowLabel,
} from "@/lib/rankings/derive";
import type { RankingsWindow } from "@/lib/rankings/types";
import type { RankingsData } from "@/lib/rankings/types";

const TIMER_HINT = "systemctl --user status llm-telemetry-rankings.timer";

function ErrorCard({
  why,
  lastError,
  asOf,
}: {
  why: string;
  lastError: string;
  asOf?: string;
}) {
  return (
    <div className="card rt-card" data-rk-state="error">
      <div className="lbl">
        <b>Rankings unavailable.</b> {why}
        {asOf ? <span className="muted"> Last good data {asOf}.</span> : null}
      </div>
      {lastError ? (
        <div className="muted" style={{ fontSize: "var(--fs-xs)", marginTop: 8 }}>
          {lastError}
        </div>
      ) : null}
      <div className="muted" style={{ fontSize: "var(--fs-xs)", marginTop: 8 }}>
        Where to look: <code>{TIMER_HINT}</code>
      </div>
    </div>
  );
}

export default function RankingsView({
  data,
  span,
}: {
  data: RankingsData;
  span?: string;
}) {
  if (!data || data.status !== "ok" || !data.views) {
    const le = data?.last_error;
    const why = le
      ? `${le.reason || "collector failed"}${le.at ? ` (at ${le.at})` : ""}`
      : data?.detail ||
        "Set OPENROUTER_API_KEY and run the rankings collector; nothing is shown rather than a guess.";
    return <ErrorCard why={why} lastError={le ? why : ""} asOf={data?.as_of} />;
  }
  const { id, wins } = pickWindow(data, span);
  if (!id)
    return <ErrorCard why="collector payload carries no usable window" lastError="" />;
  const cur: RankingsWindow = data.views?.[id] || {
    days: 0,
    start: "",
    end: "",
    total: 0,
    top: [],
    other: { tokens: 0, share: 0, models: 0 },
  };
  const fresh = freshness(data);
  const rows = rowsOf(cur);
  const ntop = (cur.top || []).length;
  return (
    <div className="card p-4" data-rk-window={id} data-rk-fresh={fresh.state}>
      <div className="rk-head">
        <div>
          <div className="lbl">
            OpenRouter rankings · {windowLabel(id)} ({cur.days}d)
            <span
              className={`pv-freshpill${fresh.state === "old" ? " old" : ""}`}
              data-fresh-state={fresh.state}
              title={`usable window ${cur.start} → ${cur.end} · fetched ${fresh.label} · amber past 48h · fed by llm-telemetry-rankings.timer`}
            >
              · {cur.start} → {cur.end} · fetched {fresh.label}
            </span>
          </div>
          <div className="muted rk-sub">
            {cur.start} → {cur.end} · {fmt(cur.total)} tokens total · {data.source || ""}
          </div>
        </div>
        <RankingsSeg wins={wins} current={id} />
      </div>
      <table className="rk-table">
        <thead>
          <tr>
            <th className="lbl rk-th-l">#</th>
            <th className="lbl rk-th-l">Model</th>
            <th className="lbl rk-th-r">Tokens</th>
            <th className="lbl rk-th-l">Share</th>
            <th className="lbl rk-th-r">
              <span
                title="Each row compares the second half of the selected window against its first half, in share-of-tokens percentage points — that is what collect_rankings.py computes, so it is not always a 7-day trend."
                style={{ cursor: "help", borderBottom: "1px dotted currentColor" }}
              >
                Trend ⓘ
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={r.other ? "rk-other" : undefined} data-pin={r.other ? "end" : undefined}>
              <td className="muted">{r.rank}</td>
              <td title={r.fullName}>
                <RtLogo prov={providerOf(r.fullName)} size={16} /> {r.model}
                {r.other ? (
                  <span
                    className="muted"
                    title={`${r.otherModels} more ranked models plus the long tail, outside this board's top ${ntop}`}
                  >
                    {" "}
                    ({r.otherModels} more)
                  </span>
                ) : null}
              </td>
              <td className="num">{r.tokens}</td>
              <td>
                <span className="bar">
                  <span
                    className={r.other ? "muted" : undefined}
                    style={{ width: `${r.share.toFixed(1)}%`, background: r.barColor }}
                  />
                </span>{" "}
                {r.shareText}
              </td>
              <td className="num">
                {r.trend ? (
                  <span
                    style={{ color: r.trend.tone === "ok" ? "var(--z-ok)" : r.trend.tone === "bad" ? "var(--z-bad)" : undefined }}
                    title={r.trend.title}
                  >
                    {r.trend.text}
                  </span>
                ) : (
                  <span className="muted">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="muted rk-sub" style={{ marginTop: 8 }}>
        {data.attribution?.url || ""}
      </div>
    </div>
  );
}


