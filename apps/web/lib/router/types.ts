// T-24: types for router-data.json (collect_router.py). Shapes follow the
// collector's writer, not guesses; optional fields are those the legacy
// routerview.js guarded with `||`/`?.` — missing means the same n/a the
// Python dashboard rendered.
export interface RouterEndpoint {
  provider: string;
  model: string;
  url?: string;
  prov?: string;
  effort?: string;
  fallbacks?: number;
  max_children?: number;
  fanout?: string;
  task?: string;
  doc?: string;
}

export interface RouterTierWhy {
  category: string;
  level: string;
}

export interface RouterTier {
  name: string;
  doc: string;
  mode: string;
  escalate_to: string | null;
  escalated_from?: string[];
  why: RouterTierWhy[];
  pool: RouterEndpoint[];
  fallback: RouterEndpoint[];
}

export interface RouterClassifier {
  pool?: RouterEndpoint[];
  timeout_s?: number;
  history_turns?: number;
}

export interface RouterTierRouter {
  enabled: boolean;
  default_tier: string;
  cooldown_s?: number;
  restore_primary?: boolean;
  classifier?: RouterClassifier | null;
  tiers: RouterTier[];
  routes?: Record<string, Record<string, string>>;
  custom_routes?: string[];
}

export interface RouterCred {
  label?: string;
  source?: string;
  auth_type?: string;
  last_status?: string;
}

export interface RouterAuthSlot {
  prov: string;
  type: string;
  creds?: RouterCred[];
  note?: string;
}

export interface RouterRecentDecision {
  ts: number;
  reason: string;
  tier: string;
  used: string;
  model: string;
  prov: string;
}

export interface RouterDecisions {
  window_days: number;
  total: number;
  by_tier?: Record<string, number>;
  by_route?: Record<string, number>;
  by_model?: Record<string, number>;
  escalations: number;
  defaulted: number;
  failed_open: number;
  budget_exhausted: number;
  classifier_failures?: Record<string, number>;
  recent: RouterRecentDecision[];
}

export interface RouterMoa {
  refs: RouterEndpoint[];
  agg: RouterEndpoint;
  fanout?: string;
}

export interface RouterProfile {
  primary?: RouterEndpoint;
  chain?: RouterEndpoint[];
  tasks?: RouterEndpoint[];
  delegation?: RouterEndpoint | null;
  moa?: RouterMoa | null;
  tier_router?: RouterTierRouter | null;
  auth: Record<string, RouterAuthSlot>;
  decisions?: RouterDecisions | null;
}

export interface RouterVocab {
  categories?: string[];
  levels?: string[];
  category_doc?: Record<string, string>;
  level_doc?: Record<string, string>;
}

export interface RouterData {
  schema_version: number;
  profiles: Record<string, RouterProfile>;
  vocab?: RouterVocab | null;
  collected_at?: number;
}
