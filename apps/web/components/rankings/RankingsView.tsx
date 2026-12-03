// T-24: Rankings view port (views.js renderRankings, its 239/243 region).
// Server component mirroring the legacy card: header with the freshness pill,
// segmented window chooser (client radio group), and the top-N table with the
// pinned "Other" row. Unavailable boards say which timer to inspect and why
// the collector failed — never a guessed empty board.
import RankingsSeg from "@/components/rankings/RankingsSeg";
import RankingsTable from "@/components/rankings/RankingsTable";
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

// The payload's own reason, surfaced in every error branch (the window-missing
// branch used to swallow it): a stale collector message must be readable
// without opening the raw JSON file.
function payloadReason(data: RankingsData | null): string {
  const le = data?.last_error;
  if (le)
    return `${le.reason || "collector failed"}${le.at ? ` (at ${le.at})` : ""}${le.detail ? ` — ${le.detail}` : ""}`;
  return data?.detail || "";
}

export default function RankingsView({
  data,
  span,
  provmap,
}: {
  data: RankingsData;
  span?: string;
  /** views.js MODEL_PROV: billing evidence rows -> short model -> prov key. */
  provmap?: Record<string, string> | null;
}) {
  if (!data || data.status !== "ok" || !data.views) {
    const why =
      data?.detail ||
      (data?.last_error
        ? payloadReason(data)
        : "Set OPENROUTER_API_KEY and run the rankings collector; nothing is shown rather than a guess.");
    return <ErrorCard why={why} lastError={payloadReason(data)} asOf={data?.as_of} />;
  }
  const { id, wins } = pickWindow(data, span);
  if (!id)
    return (
      <ErrorCard
        why="collector payload carries no usable window"
        lastError={payloadReason(data)}
        asOf={data.as_of}
      />
    );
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
      <RankingsTable rows={rows} ntop={ntop} provmap={provmap} />
      <div className="muted rk-sub" style={{ marginTop: 8 }}>
        {data.attribution?.url || ""}
      </div>
    </div>
  );
}


