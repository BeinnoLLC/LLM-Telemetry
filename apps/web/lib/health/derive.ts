// T-24: derivation for the Health view, ported from views.js
// renderHealth (2401-2464), renderHealthSummary (2627-2667), renderStalePolicy
// (2601-2627), renderLifecycle (2465-2486), renderOutcomes (2495-2554),
// renderToolReliability (2562-2596), renderDeleg (2338-2400) and the failure
// helpers (2668-2724, 2694-2783). Pure functions; the legacy formulas (rate
// colour cuts, ≥5-call judging, silent-bucket policy, failure grouping) carry
// over unchanged. Colours are token strings — no hex literals.
import { colorOfModel } from "@/lib/usage-cost/usage";
import type {
  AnalyticsData,
  Delegations,
  FailureEvent,
  HealthProfile,
  HealthRow,
  Outcomes,
  PressureSession,
  Stale,
  StaleKey,
  TopCmd,
  ToolStat,
} from "./types";

// palette.js short/ago/money — identical behaviour to the rankings port.
export function short(m: string | null | undefined): string {
  return m == null ? "" : String(m).split("/").pop() || "";
}

export function ago(s: number): string {
  return s < 60
    ? `${s}s`
    : s < 3600
      ? `${Math.round(s / 60)}m`
      : s < 172800
        ? `${Math.round(s / 3600)}h`
        : `${Math.round(s / 86400)}d`;
}

export function money(v: number | undefined | null): string {
  return v
    ? "$" + (+v).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : "—";
}

const MU = "var(--muted)";

// views.js:2290-2299 — FKIND, token colours only (tokens.css owns literals).
export const FKIND: Record<string, { c: string; t: string }> = {
  rate_limit: { c: "var(--c-amber)", t: "throttled" },
  overloaded: { c: "var(--c-orange)", t: "overloaded" },
  timeout: { c: "var(--c-slate)", t: "timeout" },
  auth: { c: "var(--c-red)", t: "auth" },
  server_error: { c: "var(--c-violet)", t: "5xx" },
  unavailable: { c: "var(--c-teal)", t: "unavailable" },
  tool: { c: "var(--c-indigo)", t: "tool" },
};

export function fk(k: string | undefined | null): { c: string; t: string } {
  return (k && FKIND[k]) || { c: MU, t: k || "—" };
}

// views.js:2306-2314 — total-failure wash behind the bar, expressed as a
// token colour-mix instead of the legacy rgba literal.
export const FAILTRACK =
  "color-mix(in srgb,var(--z-bad) 22%,transparent)";

// views.js:2318 — green above 95%, amber 80-95, red below.
export function rateColor(r: number | null | undefined): string {
  return r === null || r === undefined
    ? MU
    : r >= 95
      ? "var(--c-green)"
      : r >= 80
        ? "var(--c-amber)"
        : "var(--c-red)";
}

export function colorOf(m: string | null | undefined): string {
  return colorOfModel(m || "");
}

// views.js:2599 — display order of the freshness table.
export const STALE_LABELS: Record<StaleKey, string> = {
  prices: "Prices",
  rankings: "Rankings",
  router: "Router",
  quota: "Quota",
  analytics: "Analytics",
};

// views.js:2668-2682 — same model + kind + cleaned message is one problem.
export function failMsgClean(m: string | undefined | null): string {
  const s = String(m || "");
  const t = s.match(/"title"\s*:\s*"([^"]+)"/);
  const code = s.match(/^HTTP (\d{3})/);
  if (t) return (code ? `HTTP ${code[1]} · ` : "") + t[1];
  return s
    .replace(/\bthread=\S+/g, "")
    .replace(/\bprompt-turn-[\w:.-]+/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

// views.js:2683-2689
export const HTTP_WORDS: Record<string, string> = {
  400: "Bad request",
  401: "Not authorised",
  403: "Forbidden",
  404: "Not found",
  408: "Request timed out",
  413: "Request too large",
  429: "Rate limited",
  500: "Provider server error",
  502: "Bad gateway",
  503: "Provider unavailable",
  504: "Gateway timeout",
  524: "Provider timed out",
};

// views.js:2690-2712 — one readable line; the raw text stays in the title.
export function failMsgHuman(m: string | undefined | null): string {
  const s = String(m || "").trim();
  const json = s.match(/"(?:message|detail|title)"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  const kv = s.match(/\b\w+=\S/g) || [];
  const et = s.match(/\berror_type=([A-Za-z_.]+)/);
  const host = s.match(/\bbase_url=(?:https?:\/\/)?([^\s\/,'")]+)/);
  const code = s.match(/\b(?:HTTP|status(?:_code)?[= :]+)\s*(\d{3})\b/i);
  if (!json && !et && !host && kv.length < 2) return s;
  const words = code && HTTP_WORDS[code[1]];
  let why = json
    ? json[1].replace(/\\"/g, '"').replace(/\\n/g, " ")
    : et
      ? et[1]
          .split(".")
          .pop()!
          .replace(/([a-z])([A-Z])/g, "$1 $2")
          .replace(/_/g, " ")
          .toLowerCase()
          .replace(/^./, (c) => c.toUpperCase())
      : "";
  if (!why && !words)
    why = s.replace(/\b\w+=\S+/g, "").replace(/\s{2,}/g, " ").trim();
  const out = [
    words ? `${words} (HTTP ${code![1]})` : code ? `HTTP ${code[1]}` : "",
    why,
    host ? `via ${host[1]}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return out.length > 160 ? out.slice(0, 157) + "…" : out;
}

export interface FailureGroup {
  model: string;
  kind: string;
  msg: string;
  raw: string;
  n: number;
  first: string;
  last: string;
}

// views.js:2713-2723
export function groupFailures(F: FailureEvent[]): FailureGroup[] {
  const g = new Map<string, FailureGroup>();
  F.forEach((f) => {
    const msg = failMsgClean(f.msg);
    const key = short(f.model) + "|" + f.kind + "|" + msg;
    const e = g.get(key);
    if (e) {
      e.n++;
      if ((f.when || "") > e.last) e.last = f.when || "";
      if ((f.when || "") < e.first) e.first = f.when || "";
    } else {
      g.set(key, {
        model: f.model || "",
        kind: f.kind || "",
        msg,
        raw: f.msg || "",
        n: 1,
        first: f.when || "",
        last: f.when || "",
      });
    }
  });
  return [...g.values()].sort((a, b) => b.last.localeCompare(a.last));
}

// views.js:2401-2420 — per-model health rows, thinned of zero-call rows,
// scoped to the models a filtered project actually used (#46).
export function selectHealthRows(
  p: HealthProfile | undefined,
  project: string,
): HealthRow[] {
  let H = (p?.health || []).filter((h) => (h.total ?? 0) > 0);
  if (project) {
    const modelsUsed = new Set(
      (p?.rows || [])
        .filter((r) => (r.project || "Unattributed") === project)
        .map((r) => r.model || ""),
    );
    H = H.filter((h) => modelsUsed.has(h.model || ""));
  }
  return H;
}

// Profile resolution mirrors lib/usage-cost/usage.ts: ?profile= wins only if
// the payload carries it, else the first profile key.
export function resolveProfile(
  data: AnalyticsData | null,
  wanted: string,
): { key: string | null; profile: HealthProfile | undefined } {
  const profiles = data?.profiles ?? {};
  const keys = Object.keys(profiles);
  const key = wanted && keys.includes(wanted) ? wanted : keys[0] ?? null;
  return { key, profile: key ? profiles[key] : undefined };
}

// views.js:2627-2667 — headline strip, derived from the same rows the grid
// shows. "Worst" needs ≥5 calls to mean something (a 0/1 must not win).
export function healthSummary(
  H: HealthRow[],
  F: FailureEvent[],
): Array<{
  value: string;
  extra?: string;
  label: string;
  color?: string;
  sub?: string;
  icon: "check" | "alert" | "layers" | "target";
}> {
  const tot = H.reduce((a, h) => a + (h.total ?? 0), 0);
  const ok = H.reduce((a, h) => a + (h.ok ?? 0), 0);
  const rate = tot ? +((ok / tot) * 100).toFixed(1) : null;
  const failing = H.filter((h) => (h.fail ?? 0) > 0);
  const judged = failing
    .filter((h) => (h.total ?? 0) >= 5)
    .sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101));
  const worst = judged[0];
  return [
    {
      value: rate === null ? "—" : rate + "%",
      label: "Overall success",
      color: rate === null ? undefined : rateColor(rate),
      sub: `${ok.toLocaleString()} of ${tot.toLocaleString()} calls`,
      icon: "check",
    },
    {
      value: F.length.toLocaleString(),
      label: "Failures · last 7 days",
      color: F.length ? "var(--c-red)" : "var(--c-green)",
      sub: F.length ? `${groupFailures(F).length} distinct errors` : "none recorded",
      icon: "alert",
    },
    {
      value: `${failing.length}`,
      extra: `of ${H.length}`,
      label: "Models with failures",
      color: "var(--chart-3)",
      icon: "layers",
    },
    {
      value: worst ? short(worst.model) : "—",
      label: "Least reliable (≥5 calls)",
      color: worst ? colorOf(short(worst.model)) : MU,
      sub: worst
        ? `${worst.rate}% · ${(worst.fail ?? 0).toLocaleString()} failed`
        : "nothing below 100%",
      icon: "target",
    },
  ];
}

// views.js:2601-2625 — freshness rows for the stale-policy table.
export function staleRows(
  stale: Stale | undefined,
): Array<{
  key: StaleKey;
  name: string;
  ageLabel: string;
  state: "unknown" | "stale" | "fresh";
  policy: string;
  timer: string;
  lastError: string;
}> {
  const st = stale || {};
  return (Object.keys(STALE_LABELS) as StaleKey[])
    .filter((k) => st[k])
    .map((k) => {
      const r = st[k]!;
      const state =
        r.age_s == null ? "unknown" : r.stale ? "stale" : "fresh";
      return {
        key: k,
        name: STALE_LABELS[k],
        ageLabel:
          r.age_s == null
            ? "no data"
            : ago(r.age_s) + (r.stale ? " · stale" : ""),
        state,
        policy: `stale after ${ago(r.policy_s ?? 0)}`,
        timer: `${r.timer || ""} · every ${ago(r.cadence_s || 0)}`,
        lastError: r.last_error || "",
      };
    });
}

// views.js:2607-2617 — the amber cost-stale note under the rates.
export function costStaleNote(stale: Stale | undefined): string | null {
  const pr = (stale || {}).prices;
  if (!pr || !pr.stale || pr.age_s == null) return null;
  return `Rates last refreshed ${ago(pr.age_s)} ago (policy ${ago(pr.policy_s ?? 0)}); costs use the last good price sheet.`;
}

// views.js:2492-2494
export const OUTCOME_ABNORMAL = new Set([
  "(none)",
  "startup_orphan_reap",
  "ws_orphan_reap",
]);
export const OUTCOME_LABELS: Record<string, string> = {
  "(none)": "Ended silently",
  startup_orphan_reap: "Reaped (startup)",
  ws_orphan_reap: "Reaped (websocket)",
};

export interface OutcomeKpi {
  value: string;
  label: string;
  color?: string;
}

// views.js:2500-2511 — end_reason breakdown KPIs; the silent bucket is NEVER
// folded into a clean count (that is the whole point of the card).
export function outcomeKpis(o: Outcomes): OutcomeKpi[] {
  const byReason = o.by_reason || {};
  const total = Object.values(byReason).reduce((a, n) => a + n, 0);
  const reapedN = (o.reaped || []).length;
  const silentN = (o.silent || []).length;
  if (!total) return [];
  return [
    { value: total.toLocaleString(), label: "Sessions ended · 30d" },
    {
      value: reapedN.toLocaleString(),
      label: "Orphan reaps",
      color: reapedN ? "var(--c-red)" : "var(--c-green)",
    },
    {
      value: silentN.toLocaleString(),
      label: "Ended silently",
      color: silentN ? "var(--c-amber)" : "var(--c-green)",
    },
    {
      // views.js:2511 — total ? pct.toFixed(1)+'%' : '—'
      value: total
        ? ((100 * (total - reapedN - silentN)) / total).toFixed(1) + "%"
        : "—",
      label: "Ended cleanly",
    },
  ];
}

// views.js:2516-2532 — per-source reason mix, worst reason first.
export function outcomeBySource(
  o: Outcomes,
): Array<{ src: string; srcTotal: number; chips: Array<{ label: string; n: number; abnormal: boolean; reason: string }> }> {
  const bySource = o.by_source_reason || {};
  return Object.entries(bySource).map(([src, reasons]) => {
    const srcTotal = Object.values(reasons).reduce((a, n) => a + n, 0);
    const chips = Object.entries(reasons)
      .sort((a, b) => b[1] - a[1])
      .map(([reason, n]) => ({
        reason,
        label: OUTCOME_LABELS[reason] || reason,
        n,
        abnormal: OUTCOME_ABNORMAL.has(reason),
      }));
    return { src, srcTotal, chips };
  });
}

export interface ToolRow {
  name: string;
  calls: number;
  rateText: string;
  rateColor: string;
  arrow: { up: boolean; title: string } | null;
  wasted: string;
}

// views.js:2562-2595 — per-tool fail rate, trend vs the prior 30-day window
// (arrow suppressed when |delta| < 0.01), and wasted-token cost.
export function toolRows(tools: ToolStat[] | undefined): ToolRow[] {
  return (tools || []).map((t) => {
    const rateText =
      t.fail_rate == null
        ? "no confident calls"
        : `${((t.fail_rate ?? 0) * 100).toFixed(1)}%`;
    const rc =
      t.fail_rate == null
        ? ""
        : (t.fail_rate ?? 0) >= 0.2
          ? "var(--c-red)"
          : (t.fail_rate ?? 0) > 0
            ? "var(--c-amber)"
            : "var(--c-green)";
    let arrow: ToolRow["arrow"] = null;
    if (t.prev_fail_rate != null && t.fail_rate != null) {
      const delta = t.fail_rate - t.prev_fail_rate;
      if (Math.abs(delta) >= 0.01) {
        const up = delta > 0;
        arrow = {
          up,
          title: `was ${(t.prev_fail_rate * 100).toFixed(1)}% in the prior 30 days`,
        };
      }
    }
    return {
      name: t.name || "",
      calls: t.calls ?? 0,
      rateText,
      rateColor: rc,
      arrow,
      wasted: t.tok_wasted
        ? `${t.tok_wasted.toLocaleString()} tok wasted`
        : "",
    };
  });
}

export interface DelegDerived {
  visible: boolean;
  kpis: Array<{ n: string; cls: string; label: string }>;
  models: Array<{ model: string; rate: number; w: number; cls: string; meta: string }>;
  reasons: Array<{ k: string; v: number }>;
  tools: Array<{ tool: string; rate: number; w: number; cls: string; meta: string }>;
  recent: Array<{ ok: boolean; goal: string; model: string; when: string; why: string }>;
}

// views.js:2338-2400 — delegated runs, measured by the runtime. A ≥95%
// completion rate reads as ok, anything lower as bad — identical cuts.
export function delegDerived(g: Delegations | null | undefined): DelegDerived {
  if (!g || !g.children) {
    return {
      visible: false,
      kpis: [],
      models: [],
      reasons: [],
      tools: [],
      recent: [],
    };
  }
  const okCls = (rate: number) => (rate >= 95 ? "ok" : "bad");
  const bad = (g.children ?? 0) - (g.ok ?? 0);
  return {
    visible: true,
    kpis: [
      { n: String(g.children ?? 0), cls: "", label: "children" },
      {
        n: `${g.rate ?? 0}%`,
        cls: okCls(g.rate ?? 0),
        label: "completed",
      },
      { n: `${g.wasted_hours ?? 0}h`, cls: bad ? "bad" : "", label: "burned on failures" },
      { n: money(g.cost_usd), cls: "", label: "child spend" },
    ],
    models: (g.by_model || []).map((m) => ({
      model: m.model || "",
      rate: m.rate ?? 0,
      w: Math.max(0, Math.min(100, m.rate ?? 0)),
      cls: okCls(m.rate ?? 0),
      meta: `${m.n ?? 0} run${m.n === 1 ? "" : "s"}${m.wasted_hours ? ` · ${m.wasted_hours}h lost` : ""}`,
    })),
    reasons: Object.entries(g.reasons || {}).map(([k, v]) => ({ k, v })),
    tools: (g.tools || []).slice(0, 8).map((t) => ({
      tool: t.tool || "",
      rate: t.rate ?? 0,
      w: Math.max(0, Math.min(100, t.rate ?? 0)),
      cls: okCls(t.rate ?? 0),
      meta: `${t.calls ?? 0} call${t.calls === 1 ? "" : "s"}${t.fail ? ` · ${t.fail} failed` : ""}`,
    })),
    recent: (g.recent || []).slice(0, 12).map((r) => {
      const okc = r.status === "completed";
      return {
        ok: okc,
        goal: r.goal || "(no goal recorded)",
        model: r.model || "",
        when: ago(r.seconds ?? 0),
        why: okc ? "" : r.failure_reason || r.exit_reason || r.status || "",
      };
    }),
  };
}

export interface PressureRow {
  title: string;
  bits: string;
  error: boolean;
  errorText: string;
}

// views.js:2465-2486 — compression-pressure sessions, capped at 20.
export function pressureRows(sessions: PressureSession[] | undefined): {
  count: number;
  rows: PressureRow[];
} {
  const list = sessions || [];
  return {
    count: list.length,
    rows: list.slice(0, 20).map((s) => {
      const bits: string[] = [];
      if ((s.fallback_streak ?? 0) > 0) bits.push(`fallback streak ${s.fallback_streak}`);
      if ((s.ineffective_count ?? 0) > 0) bits.push(`${s.ineffective_count} ineffective`);
      return {
        title: s.title || "",
        bits: bits.join(" · "),
        error: Boolean(s.error),
        errorText: s.error ? failMsgHuman(s.error) : "",
      };
    }),
  };
}

export { type TopCmd, type ToolStat };
