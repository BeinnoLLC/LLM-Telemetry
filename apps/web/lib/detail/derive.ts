// T-25 RUN A: pure Detail-view derivations ported from views.js. Sources:
// renderX per-model table (views.js:890-924), renderHeatmap (3057-3136),
// renderSessionsTree (2950-3000), renderContext (3004-3045) and charts.js
// ctxSpark (350-368). No DOM here: given the analytics snapshot and the
// cross-filters these functions return the exact values the page draws.
import { ago, fmt, fmtB, short } from "../home-board/format";
import { costCell } from "../usage-cost/cost";
import {
  colorOfProvider,
  filterRows,
  inR,
  provOf,
} from "../usage-cost/usage";
import type { AnalyticsRow, UsageFilters } from "../usage-cost/types";
import type {
  CtxPayload,
  HeatCell,
  ModelTableRow,
  TreeNode,
} from "./types";

export { ago, costCell, filterRows, fmt, fmtB, inR, short };

/** Detail cross-filters reuse the Usage set (date range, project, provider,
 * model) — same filterRows order as views.js:610-626. */
export type DetailFilters = UsageFilters;

/** views.js:896 — one aggregate row per (short model, provider) pair. */
export function deriveModelTable(
  rows: readonly AnalyticsRow[],
): ModelTableRow[] {
  type Acc = Omit<ModelTableRow, "model" | "provider" | "tasks"> & { tasks: string[] };
  const byKey = new Map<string, Acc>();
  for (const r of rows) {
    const key = `${short(r.model)}|${provOf(r.provider, r.model, r.base_url)}`;
    let o = byKey.get(key);
    if (!o) {
      o = {
        calls: 0, inp: 0, outp: 0, cache: 0, up: 0, down: 0, est: 0,
        local: false, freetier: false, priced: false, tasks: [],
      };
      byKey.set(key, o);
    }
    o.calls += +(r.calls ?? 0) || 0;
    o.inp += +(r.inp ?? 0) || 0;
    o.outp += +(r.outp ?? 0) || 0;
    o.cache += +(r.cread ?? 0) || 0;
    o.est += +(r.market_value_usd ?? 0) || 0;
    o.up += (+(r.up_bytes ?? 0) || 0) + (+(r.lan_up_bytes ?? 0) || 0);
    o.down += (+(r.down_bytes ?? 0) || 0) + (+(r.lan_down_bytes ?? 0) || 0);
    if (r.cost_class === "local") {
      o.local = true;
    }
    if (r.priced || r.cost_class === "local" || r.cost_class === "preset") {
      o.priced = true;
    }
    if (r.cost_class === "free") o.freetier = true;
    const task = String(r.task ?? "");
    if (!o.tasks.includes(task)) o.tasks.push(task);
  }
  return [...byKey.entries()]
    .sort((a, b) => b[1].calls - a[1].calls)
    .map(([key, v]) => {
      const at = key.indexOf("|");
      return {
        model: key.slice(0, at),
        provider: key.slice(at + 1),
        calls: v.calls,
        inp: v.inp,
        outp: v.outp,
        cache: v.cache,
        up: v.up,
        down: v.down,
        est: v.est,
        local: v.local,
        freetier: v.freetier,
        priced: v.priced,
        tasks: v.tasks,
      };
    });
}

/** Max calls across table rows — the tasks bar normalises against it. */
export const modelTableMax = (rows: readonly ModelTableRow[]): number =>
  Math.max(...rows.map((r) => r.calls), 1);

/** views.js:905 — cost state of one table row. */
export function modelCostState(
  row: ModelTableRow,
): "" | "freetier" | "unpriced" {
  return row.freetier ? "freetier" : !row.priced && !row.local ? "unpriced" : "";
}

// ---- Activity heatmap (renderHeatmap) ------------------------------------

export interface HeatLevel {
  v: number;
}

/** views.js:3071 — quartile cuts on the observed daily volumes. */
export function heatCuts(vals: readonly number[]): [number, number, number, number] {
  const sorted = [...vals].sort((a, b) => a - b);
  const q = (p: number) =>
    sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0;
  return [q(0.25), q(0.5), q(0.75), q(0.92)];
}

/** views.js:3072 — 0 for zero, 1-5 by quartile bands. */
export function heatLevel(v: number, cuts: readonly number[]): number {
  if (!v) return 0;
  if (v <= cuts[0]) return 1;
  if (v <= cuts[1]) return 2;
  if (v <= cuts[2]) return 3;
  if (v <= cuts[3]) return 4;
  return 5;
}

const OPA = [0, 0.34, 0.52, 0.7, 0.86, 1];

/** views.js:3076-3093 — one band per provider, sized by its share of the day;
 * opacity still encodes the quartile level. Uses CSS tokens, never hex. */
export function heatCellStyle(day: { v: number; prov: Record<string, number> }, cuts: readonly number[]): string {
  const lv = heatLevel(day.v, cuts);
  if (!lv) return "";
  const parts = Object.entries(day.prov).sort((a, b) => b[1] - a[1]);
  const alpha = OPA[lv];
  const col = (k: string) =>
    `color-mix(in srgb, ${colorOfProvider(k)} ${Math.round(alpha * 100)}%, var(--border))`;
  if (parts.length === 1) return `background:${col(parts[0][0])}`;
  let acc = 0;
  const stops = parts.map(([k, n]) => {
    const from = (acc / day.v) * 100;
    acc += n;
    return `${col(k)} ${from.toFixed(2)}% ${((acc / day.v) * 100).toFixed(2)}%`;
  });
  return `background:linear-gradient(135deg, ${stops.join(",")})`;
}

/** views.js:3095 — provider shares for the cell tooltip. */
export function heatProvTip(day: { v: number; prov: Record<string, number> }): string {
  return Object.entries(day.prov)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k} ${Math.round((n / day.v) * 100)}%`)
    .join(" · ");
}

export interface HeatDay {
  d: string;
  dow: number;
  v: number;
  level: number;
  style: string;
  title: string;
  pad: boolean;
}

export interface HeatModel {
  weeks: HeatDay[][];
  heads: string[];
  legend: Array<{ key: string; count: number; color: string }>;
  activeDays: number;
  total: number;
  busiest: { d: string; v: number } | null;
  cuts: [number, number, number, number];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const iso = (d: Date): string => d.toISOString().slice(0, 10);

/** views.js:3057-3136. `today` is injected so tests and the server agree; the
 * calendar always ends on today and starts on a Sunday, 52 whole weeks back. */
export function deriveHeatmap(cells: readonly HeatCell[], today: Date): HeatModel {
  const by = new Map<string, { v: number; prov: Record<string, number> }>();
  for (const x of cells) {
    if (!x || !x.d) continue;
    let day = by.get(String(x.d));
    if (!day) {
      day = { v: 0, prov: {} };
      by.set(String(x.d), day);
    }
    const n = +(x.v ?? 0) || 0;
    day.v += n;
    // Pre-split rows (no provider fields) still work: they fall into "?" and
    // render with the neutral accent, so an old payload degrades, not throws.
    const key = x.p === undefined && x.url === undefined
      ? "?"
      : provOf(x.p, x.m, x.url);
    day.prov[key] = (day.prov[key] ?? 0) + n;
  }

  const vals = [...by.values()].map((o) => o.v).filter((v) => v > 0);
  const cuts = heatCuts(vals);

  const end = new Date(today);
  end.setHours(12, 0, 0, 0);
  const start = new Date(end);
  start.setDate(start.getDate() - 7 * 52);
  start.setDate(start.getDate() - start.getDay());

  const weeks: HeatDay[][] = [];
  const mkDay = (k: string, dow: number, pad: boolean): HeatDay => {
    const day = by.get(k);
    return {
      d: k,
      dow,
      v: day?.v ?? 0,
      level: heatLevel(day?.v ?? 0, cuts),
      style: day ? heatCellStyle(day, cuts) : "",
      title: day ? `${k} · ${(day.v ?? 0).toLocaleString()} calls · ${heatProvTip(day)}` : "",
      pad,
    };
  };
  let col: HeatDay[] = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    const k = iso(cursor);
    col.push(mkDay(k, cursor.getDay(), false));
    if (cursor.getDay() === 6) {
      weeks.push(col);
      col = [];
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  if (col.length) {
    // Future days of the running week are hidden pads (views.js:3128-3134).
    for (let r = col.length; r < 7; r++) {
      const future = new Date(end);
      future.setDate(future.getDate() + (r - (end.getDay() % 7)));
      col.push(mkDay(iso(future), r, true));
    }
    weeks.push(col);
  }

  let lastMon = -1;
  const heads = weeks.map((w) => {
    if (!w.length) return "";
    const m = new Date(`${w[0].d}T12:00:00`).getMonth();
    if (m !== lastMon) {
      lastMon = m;
      return MONTHS[m];
    }
    return "";
  });

  const seen: Record<string, number> = {};
  for (const day of by.values()) {
    for (const [k, n] of Object.entries(day.prov)) seen[k] = (seen[k] ?? 0) + n;
  }
  const legend = Object.entries(seen)
    .sort((a, b) => b[1] - a[1])
    .map(([key, count]) => ({
      key,
      count,
      color: colorOfProvider(key),
    }));

  const total = vals.reduce((a, b) => a + b, 0);
  let busiest: { d: string; v: number } | null = null;
  for (const [d, day] of by) {
    if (!busiest || day.v > busiest.v) busiest = { d, v: day.v };
  }
  return { weeks, heads, legend, activeDays: vals.length, total, busiest, cuts };
}

/** views.js:3126-3135 — the heatsub line under the calendar. */
export function heatSub(model: HeatModel): string {
  const parts = [
    `${model.activeDays} active days`,
    `${model.total.toLocaleString()} calls`,
  ];
  if (model.busiest) parts.push(`busiest ${model.busiest.d} (${model.busiest.v.toLocaleString()})`);
  return parts.join(" · ");
}

// ---- Sessions tree (renderSessionsTree + sesstreeNode) --------------------

const SRC_BADGE: Readonly<Record<string, string>> = {
  desktop: "Desktop",
  subagent: "Subagent",
  cron: "Cron",
  tui: "TUI",
  oneshot: "One-shot",
  cli: "CLI",
  gateway: "Gateway",
};

export const srcBadge = (source: unknown): string =>
  SRC_BADGE[String(source ?? "")] ?? (source ? String(source) : "—");

export interface TreeRow {
  node: TreeNode;
  depth: number;
  failing: boolean;
  dur: string;
  rollup: string;
}

/** views.js:2950-2976 — flatten a node into render rows (children inline when
 * not collapsed; `collapsed` is the set of explicitly collapsed node ids). */
export function treeRows(
  node: TreeNode,
  depth: number,
  collapsed: ReadonlySet<string>,
  out: TreeRow[] = [],
): TreeRow[] {
  const children = node.children ?? [];
  const hasKids = children.length > 0;
  const failing = /error|fail/i.test(String(node.end_reason ?? "")) &&
    node.end_reason !== "(running)";
  const dur = node.started && node.ended
    ? ago(Math.max(0, (+(node.ended ?? 0) || 0) - (+(node.started ?? 0) || 0)))
    : node.started
      ? "running"
      : "—";
  const childCount = +(node.child_count ?? 0) || 0;
  const failedCount = +(node.failed_child_count ?? 0) || 0;
  const rollup = hasKids
    ? `own + ${childCount} descendant${childCount === 1 ? "" : "s"}` +
      (failedCount ? `, ${failedCount} failed` : "")
    : "";
  out.push({ node, depth, failing, dur, rollup });
  if (hasKids && !collapsed.has(String(node.id ?? ""))) {
    for (const child of children) treeRows(child, depth + 1, collapsed, out);
  }
  return out;
}

/** views.js:2983-3000 — only roots with children are shown, cost-descending. */
export function treeRoots(tree: readonly TreeNode[] | undefined): TreeNode[] {
  const withKids = (tree ?? []).filter(
    (n) => (n.children ?? []).length > 0,
  );
  return withKids.sort((a, b) => (+(b.cost ?? 0) || 0) - (+(a.cost ?? 0) || 0));
}

export function treeSub(roots: readonly TreeNode[]): string {
  if (!roots.length) return "";
  const n = roots.length;
  return `${n} parent${n === 1 ? "" : "s"} with children`;
}

// ---- Context & compaction (renderContext + charts.js ctxSpark) ------------

export interface SparkSpec {
  points: string;
  markers: Array<{ x: string; effective: boolean; yieldTok: number }>;
  w: number;
  h: number;
}

/** charts.js:350-368 — polyline points and compaction markers, geometry only;
 * the component draws them. A session with no series renders "no data". */
export function ctxSpark(series: ReadonlyArray<[unknown, unknown]> | undefined, compactions: readonly { ts?: unknown; ineffective?: boolean; yield_tok?: unknown }[] | undefined): SparkSpec | null {
  if (!series || !series.length) return null;
  const W = 260, H = 40, pad = 2;
  const xs = series.map((p) => +(p?.[0] ?? 0));
  const ys = series.map((p) => +(p?.[1] ?? 0));
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs) || 1;
  const maxY = Math.max(...ys, 1);
  const xAt = (x: number) => pad + (maxX === minX ? 0 : (x - minX) / (maxX - minX)) * (W - 2 * pad);
  const yAt = (y: number) => H - pad - (y / maxY) * (H - 2 * pad);
  return {
    points: series
      .map((p) => `${xAt(+(p?.[0] ?? 0)).toFixed(1)},${yAt(+(p?.[1] ?? 0)).toFixed(1)}`)
      .join(" "),
    markers: (compactions ?? []).map((c) => ({
      x: xAt(+(c.ts ?? 0)).toFixed(1),
      effective: !c.ineffective,
      yieldTok: +(c.yield_tok ?? 0) || 0,
    })),
    w: W,
    h: H,
  };
}

export interface CtxSessionRow {
  id: string;
  spark: SparkSpec | null;
  compactions: number;
  ineffective: number;
}

export interface CtxModel {
  sessions: CtxSessionRow[];
  reasoning: Array<{ model: string; reasoning: number; output: number; share: number }>;
  cooldowns: Array<{ title: string; errorHead: string }>;
}

/** views.js:3004-3045 — three context lists, no invention when empty. */
export function deriveContext(ctx: CtxPayload | undefined | null): CtxModel {
  const sessions = (ctx?.sessions ?? []).map((s) => {
    const compactions = s.compactions ?? [];
    return {
      id: String(s.id ?? ""),
      spark: ctxSpark(s.series, compactions),
      compactions: compactions.length,
      ineffective: compactions.filter((c) => c.ineffective).length,
    };
  });
  const reasoning = (ctx?.reasoning_by_model ?? []).map((r) => ({
    model: String(r.model ?? ""),
    reasoning: +(r.reasoning_tokens ?? 0) || 0,
    output: +(r.output_tokens ?? 0) || 0,
    share: +(r.share ?? 0) || 0,
  }));
  const cooldowns = (ctx?.cooldowns ?? []).map((c) => ({
    title: String(c.title ?? ""),
    errorHead: String(c.error_head ?? ""),
  }));
  return { sessions, reasoning, cooldowns };
}


