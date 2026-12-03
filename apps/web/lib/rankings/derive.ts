// T-24: derivation for the Rankings view, ported from views.js renderRankings
// (3525-3731). Pure functions; the legacy formulas (window pick, freshness
// state, trend tone, share bar colour rotation) carry over unchanged.
import type { RankingsData, RankingsRow, RankingsWindow } from "./types";

// palette.js fmt — K/M/B with one decimal, identical rounding.
export function fmt(n: number): string {
  const v = +n || 0;
  for (const [u, d] of [
    ["B", 1e9],
    ["M", 1e6],
    ["K", 1e3],
  ] as const)
    if (v >= d) return (v / d).toFixed(1) + u;
  return String(Math.round(v));
}

// palette.js ago — seconds → s/m/h/d, identical boundaries.
export function ago(s: number): string {
  return s < 60
    ? `${s}s`
    : s < 3600
      ? `${Math.round(s / 60)}m`
      : s < 172800
        ? `${Math.round(s / 3600)}h`
        : `${Math.round(s / 86400)}d`;
}

// palette.js short — model name's last path segment.
export function short(m: string | null | undefined): string {
  return m == null ? "" : String(m).split("/").pop() || "";
}

export const RANKING_WINDOWS = ["day", "week", "month"] as const;
export type RankingWindowId = (typeof RANKING_WINDOWS)[number];
const WIN_LABEL: Record<string, string> = { day: "Day", week: "Week", month: "Month" };

export function windowLabel(id: string): string {
  return WIN_LABEL[id] || id;
}

// views.js:3640-3642 — available windows in the payload; ?span= wins only if
// the payload carries it, else the first available window.
export function pickWindow(
  data: RankingsData,
  span: string | undefined,
): { id: string; wins: string[] } {
  const views = data.views || {};
  const wins = RANKING_WINDOWS.filter((k) => views[k]).map(String);
  if (!wins.length) return { id: "", wins };
  if (span && wins.includes(span)) return { id: span, wins };
  return { id: wins[0], wins };
}

// views.js:3656-3661 — freshness: amber past 48 h, the LST-196 cut.
export function freshness(
  data: RankingsData,
): { age: number | null; state: "unknown" | "fresh" | "old"; label: string } {
  const ts = data.fetched_at ? Date.parse(data.fetched_at) : null;
  const age =
    ts && isFinite(ts) ? Math.max(0, Math.round((Date.now() - ts) / 1000)) : null;
  const state = age == null ? "unknown" : age < 48 * 3600 ? "fresh" : "old";
  return {
    age,
    state,
    label: age == null ? "unknown" : `${ago(age)} ago`,
  };
}

// views.js:3666-3673 — trend rendering data. Share-of-tokens percentage
// points, second half of the window vs its first half.
export function trendView(
  t: number | null | undefined,
): { text: string; tone: "ok" | "bad" | "muted"; title: string } {
  if (t == null || t === 0)
    return { text: "—", tone: "muted", title: "no earlier usage to compare against" };
  const up = t > 0;
  return {
    text: `${up ? "↑" : "↓"} ${Math.abs(t).toFixed(1)}`,
    tone: up ? "ok" : "bad",
    title: `share of tokens in the second half of this window vs its first half: ${t > 0 ? "+" : ""}${t.toFixed(1)} percentage points`,
  };
}

// views.js:3675-3687 — rows for the table; the "Other" tail row carries
// rank=0 as its marker (the legacy uses a pinned row with an em dash).
export interface RankingsRowView {
  rank: string;
  model: string;
  fullName: string;
  tokens: string;
  share: number;
  shareText: string;
  barColor: string;
  trend: ReturnType<typeof trendView> | null;
  other: boolean;
  otherModels: number;
}

// The legacy rotates five palette tokens by rank (mod 5), Other is slate.
const BAR_TOKENS = [
  "var(--pal-mint)",
  "var(--pal-indigo)",
  "var(--pal-amber)",
  "var(--pal-rose)",
  "var(--pal-slate)",
];

export function rowsOf(win: RankingsWindow): RankingsRowView[] {
  const rows: RankingsRowView[] = (win.top || []).map((r: RankingsRow) => ({
    rank: String(r.rank),
    model: short(r.model),
    fullName: r.model,
    tokens: fmt(r.tokens),
    share: Math.min(100, r.share || 0),
    shareText: `${(r.share || 0).toFixed(1)}%`,
    barColor: BAR_TOKENS[((r.rank || 1) - 1) % 5],
    trend: trendView(r.trend),
    other: false,
    otherModels: 0,
  }));
  const oth = win.other;
  if (oth && oth.tokens) {
    rows.push({
      rank: "—",
      model: "Other",
      fullName: "Other",
      tokens: fmt(oth.tokens),
      share: Math.min(100, oth.share || 0),
      shareText: `${(oth.share || 0).toFixed(1)}%`,
      barColor: "var(--pal-slate)",
      trend: null,
      other: true,
      otherModels: oth.models || 0,
    });
  }
  return rows;
}
