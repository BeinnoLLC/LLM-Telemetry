// Merged-fleet view (legacy buildAll in src/llm_telemetry/web/js/main.js:39-126,
// materialised by pvFilter as the synthetic "All" key — main.js:146 and
// router.js:1106-1131). The legacy default scope IS this merge when two or
// more profiles are collected: "2+ profiles on -> the merged view ... and is
// what `current` points at by default". Exactly one profile -> that profile's
// own data. Counters add up across profiles; lists concatenate and re-rank,
// never a blind sum.
import type {
  Delegations,
  FailureEvent,
  HealthProfile,
  PressureSession,
  ToolStat,
  TopCmd,
} from "./types";

export const ALL_KEY = "All";

const num = (v: unknown): number => (typeof v === "number" && isFinite(v) ? v : 0);

/** main.js:59-66: per-model reliability merges by summing counters and
 * keeping the newest last/last_kind/last_msg. */
function mergeHealth(profiles: readonly HealthProfile[]): NonNullable<HealthProfile["health"]> {
  const byModel: Record<string, { model: string; ok: number; fail: number; total: number; kinds: Record<string, number>; last: string; last_kind: string; last_msg: string }> = {};
  for (const p of profiles) {
    for (const h of p.health || []) {
      const m = h.model || "";
      const o = byModel[m] || (byModel[m] = { model: m, ok: 0, fail: 0, total: 0, kinds: {}, last: "", last_kind: "", last_msg: "" });
      o.ok += num(h.ok);
      o.fail += num(h.fail);
      o.total += num(h.total);
      for (const [k, v] of Object.entries(h.kinds || {})) o.kinds[k] = (o.kinds[k] || 0) + num(v);
      if ((h.last || "") > o.last) {
        o.last = h.last || "";
        o.last_kind = h.last_kind || "";
        o.last_msg = h.last_msg || "";
      }
    }
  }
  return Object.values(byModel)
    .map((h) => ({ ...h, rate: h.total ? Math.round((1000 * h.ok) / h.total) / 10 : null }))
    .sort((a, b) => b.fail - a.fail || b.total - a.total);
}

/** buildAll returns null with fewer than two real profiles (main.js:41-42). */
export function buildAllProfile(profiles: Record<string, HealthProfile> | null | undefined): HealthProfile | null {
  if (!profiles) return null;
  const names = Object.keys(profiles).filter((n) => n !== ALL_KEY);
  if (names.length < 2) return null;
  const list = names.map((n) => profiles[n]);

  const fails: FailureEvent[] = list
    .flatMap((p) => p.failures_recent || [])
    .sort((a, b) => String(b.when || "").localeCompare(String(a.when || "")))
    .slice(0, 60); // main.js:124: same cap as the per-profile list

  // end_reason counts add up across profiles (main.js:70-73).
  const ER: Record<string, number> = {};
  for (const p of list) {
    const er = (p as { end_reasons?: { reason?: string; n?: number }[] }).end_reasons || [];
    for (const r of er) {
      const k = r.reason || "unknown";
      ER[k] = (ER[k] || 0) + num(r.n);
    }
  }
  const end_reasons = Object.entries(ER)
    .map(([reason, n]) => ({ reason, n }))
    .sort((a, b) => b.n - a.n);

  // The compression-pressure list concatenates and re-ranks (main.js:74-78).
  const compression_pressure: PressureSession[] = list
    .flatMap((p) => p.compression_pressure || [])
    .sort(
      (a, b) =>
        num(b.ineffective_count) - num(a.ineffective_count) ||
        num(b.fallback_streak) - num(a.fallback_streak),
    )
    .slice(0, 40);

  // Delegation outcomes merge like health (main.js:99-107): per-child
  // counters add up across profiles; rates are re-derived from the summed
  // counters, never averaged.
  let children = 0, okN = 0, wasted = 0, cost = 0;
  const DM: Record<string, { model: string; rateN: number; n: number; wasted_hours: number }> = {};
  const RT: Record<string, number> = {};
  const DT: Record<string, { tool: string; rateN: number; calls: number; fail: number }> = {};
  const recent: Delegations["recent"] = [];
  for (const p of list) {
    const d = p.delegations || {};
    children += num(d.children);
    okN += num(d.ok);
    wasted += num(d.wasted_hours);
    cost += num(d.cost_usd);
    for (const m of d.by_model || []) {
      const k = m.model || "";
      const o = DM[k] || (DM[k] = { model: k, rateN: 0, n: 0, wasted_hours: 0 });
      o.rateN += num(m.rate) * num(m.n);
      o.n += num(m.n);
      o.wasted_hours += num(m.wasted_hours);
    }
    for (const [k, v] of Object.entries(d.reasons || {})) RT[k] = (RT[k] || 0) + num(v);
    for (const t of d.tools || []) {
      const k = t.tool || "";
      const o = DT[k] || (DT[k] = { tool: k, rateN: 0, calls: 0, fail: 0 });
      o.calls += num(t.calls);
      o.fail += num(t.fail);
      o.rateN += num(t.rate) * num(t.calls);
    }
    recent.push(...(d.recent || []));
  }
  const delegations: Delegations = {
    children,
    ok: okN,
    wasted_hours: wasted,
    cost_usd: cost,
    rate: children ? Math.round((1000 * okN) / children) / 10 : undefined,
    by_model: Object.values(DM)
      .map((m) => ({ model: m.model, rate: m.n ? Math.round((1000 * m.rateN) / m.n) / 10 : 0, n: m.n, wasted_hours: m.wasted_hours }))
      .sort((a, b) => b.n - a.n),
    reasons: RT,
    tools: Object.values(DT).map((t) => ({ ...t, rate: t.calls ? Math.round((1000 * t.rateN) / t.calls) / 10 : 0 })),
    recent: recent.slice(0, 60),
  };

  // Tool reliability: merge per-tool stats (calls add up; the fail-rate is
  // re-derived from the summed counters, not averaged).
  const TT: Record<string, { name: string; calls: number; fail_rate: number; prev_fail_rate: number; tok_wasted: number }> = {};
  for (const p of list) {
    for (const t of (p.tools || []) as ToolStat[]) {
      const k = t.name || "";
      const o = TT[k] || (TT[k] = { name: k, calls: 0, fail_rate: 0, prev_fail_rate: 0, tok_wasted: 0 });
      o.calls += num(t.calls);
      o.fail_rate += num(t.fail_rate) * num(t.calls);
      o.prev_fail_rate += num(t.prev_fail_rate) * num(t.calls);
      o.tok_wasted += num(t.tok_wasted);
    }
  }
  const tools = Object.values(TT)
    .map((t) => ({
      ...t,
      fail_rate: t.calls ? (t.fail_rate / t.calls) : null,
      prev_fail_rate: t.calls ? (t.prev_fail_rate / t.calls) : null,
    }))
    .sort((a, b) => b.calls - a.calls);

  const TC: Record<string, number> = {};
  for (const p of list) for (const c of p.terminal_top_fail_commands || [] as TopCmd[]) TC[c.cmd || ""] = (TC[c.cmd || ""] || 0) + num(c.n);
  const terminal_top_fail_commands: TopCmd[] = Object.entries(TC)
    .map(([cmd, n]) => ({ cmd, n }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 20);

  return {
    health: mergeHealth(list),
    failures_recent: fails,
    compression_pressure,
    delegations,
    tools,
    terminal_top_fail_commands,
    end_reasons,
  };
}

export interface ProfileScope {
  key: string;
  profile: HealthProfile | null;
  merged: boolean;
  names: string[];
}

/**
 * Legacy scope rules (router.js pvSyncCurrent + pvFilter): default is the
 * merged fleet view when 2+ profiles exist, the single profile otherwise;
 * an explicit ?profile= picks that one profile.
 */
export function resolveScope(
  data: { profiles?: Record<string, HealthProfile> | null } | null | undefined,
  wanted?: string,
): ProfileScope {
  const profiles = data?.profiles || {};
  const names = Object.keys(profiles).filter((n) => n !== ALL_KEY);
  const merged = buildAllProfile(profiles);
  const key = wanted && wanted !== ALL_KEY && profiles[wanted] ? wanted : names.length >= 2 && merged ? ALL_KEY : names[0] || "";
  const profile = key === ALL_KEY ? merged : profiles[key] || null;
  return { key, profile, merged: key === ALL_KEY, names };
}
