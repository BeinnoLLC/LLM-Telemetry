// T-24: types for the Health view. The legacy renderers (views.js
// renderHealth 2401-2464, renderDeleg 2338-2400, renderStalePolicy 2601-2627,
// renderHealthSummary 2627-2667, renderLifecycle 2465-2486, renderOutcomes
// 2495-2554, renderToolReliability 2562-2596, renderFailures 2694-2783) all
// read the per-profile section of analytics-data.json plus DATA.stale, so the
// types mirror exactly the fields those renderers touch. Unknown fields are
// allowed through: the renderers already tolerate a sparse payload.
export interface HealthRow {
  model?: string;
  ok?: number;
  fail?: number;
  total?: number;
  rate?: number | null;
  kinds?: Record<string, number>;
  // newest-failure evidence, carried by the merged view (main.js:63-65)
  last?: string;
  last_kind?: string;
  last_msg?: string;
}

export interface FailureEvent {
  model?: string;
  kind?: string;
  msg?: string;
  when?: string;
}

export interface PressureSession {
  id?: string;
  title?: string;
  fallback_streak?: number;
  ineffective_count?: number;
  error?: string;
}

export interface SilentSession {
  id?: string;
  title?: string;
  source?: string;
  model?: string;
}

export interface ReapTrendDay {
  date?: string;
  n?: number;
}

// P10-03 (#91): by_reason/by_source_reason/reaped/silent/reap_trend — the
// collector's own aggregates; the view never re-derives pass/fail.
export interface Outcomes {
  by_reason?: Record<string, number>;
  by_source_reason?: Record<string, Record<string, number>>;
  reaped?: string[];
  silent?: SilentSession[];
  reap_trend?: ReapTrendDay[];
}

// P10-04 (#92): classification happened server-side (tool_outcomes.py);
// fail_rate/prev_fail_rate may be null when there are no confident calls.
export interface ToolStat {
  name?: string;
  calls?: number;
  fail_rate?: number | null;
  prev_fail_rate?: number | null;
  tok_wasted?: number;
}

export interface TopCmd {
  cmd?: string;
  n?: number;
}

export interface StaleSource {
  age_s?: number | null;
  stale?: boolean;
  policy_s?: number;
  timer?: string;
  cadence_s?: number;
  last_error?: string;
}

// Legacy STALE_LABELS keys, in that order (views.js:2599).
export type StaleKey = "prices" | "rankings" | "router" | "quota" | "analytics";

export type Stale = Partial<Record<StaleKey, StaleSource>>;

export interface DelegModel {
  model?: string;
  rate?: number;
  n?: number;
  wasted_hours?: number;
}

export interface DelegTool {
  tool?: string;
  rate?: number;
  calls?: number;
  fail?: number;
}

export interface DelegRun {
  goal?: string;
  status?: string;
  model?: string;
  seconds?: number;
  failure_reason?: string;
  exit_reason?: string;
}

// Delegation outcomes (#90): measured by the runtime, never inferred.
export interface Delegations {
  children?: number;
  ok?: number;
  rate?: number;
  wasted_hours?: number;
  cost_usd?: number;
  by_model?: DelegModel[];
  reasons?: Record<string, number>;
  tools?: DelegTool[];
  recent?: DelegRun[];
}

// Only the ledger-row fields the Health page reads (project scoping, #46).
export interface HealthLedgerRow {
  model?: string;
  project?: string | null;
}

export interface HealthProfile {
  health?: HealthRow[];
  failures_recent?: FailureEvent[];
  compression_pressure?: PressureSession[];
  outcomes?: Outcomes | null;
  tools?: ToolStat[];
  terminal_top_fail_commands?: TopCmd[];
  delegations?: Delegations | null;
  // merged view only (main.js:70-73): per-profile end_reason counts
  end_reasons?: { reason?: string; n?: number }[];
  rows?: HealthLedgerRow[];
}

export interface AnalyticsData {
  schema_version?: unknown;
  generated?: string;
  stale?: Stale;
  profiles?: Record<string, HealthProfile>;
  // top-level billing rows (main.js DATA.rows) — provider evidence for marks
  rows?: ProviderEvidenceRow[];
}

export interface HealthSnapshot {
  analytics: AnalyticsData | null;
}

// One billing row at the payload top level (DATA.rows on the legacy page,
// main.js:783): the provider evidence buildModelProv consumes.
export interface ProviderEvidenceRow {
  model?: string | null;
  provider?: string | null;
  base_url?: string | null;
}
