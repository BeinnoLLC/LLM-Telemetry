// T-24: types for quota-data.json (collect_quota.py — the Hermes quota
// plugin's cache, whitelisted). Ids, verdicts and counters only; never a
// credential.
export interface QuotaWindow {
  label?: string;
  used_percent?: number | null;
  reset_at?: string | null;
}

export interface QuotaAccount {
  id?: string;
  label?: string;
  status?: string;
  in_use?: boolean;
  auth_type?: string;
  source?: string;
  expires_at_ms?: string | number | null;
  request_count?: string | number | null;
  failure_reason?: string | null;
  last_error_reason?: string | null;
  last_error_code?: string | number | null;
  last_error_reset_at?: string | null;
  models?: string[];
  usage?: QuotaWindow[];
}

export interface QuotaBalance {
  total_balance?: string | null;
  granted_balance?: string | null;
  topped_up_balance?: string | null;
  currency?: string | null;
}

export interface QuotaProvider {
  id?: string;
  label?: string;
  plan?: string | null;
  attention?: boolean;
  unavailable_reason?: string | null;
  api_calls_available?: boolean | null;
  max_used_percent?: number | null;
  windows?: QuotaWindow[];
  accounts?: QuotaAccount[];
  balances?: QuotaBalance[];
  details?: string[];
}

export interface QuotaProfile {
  providers?: Record<string, QuotaProvider>;
  cache_fetched_at?: string | null;
  note?: string | null;
}

export interface QuotaSummary {
  providers?: number;
  available?: number;
  attention?: number;
  accounts?: number;
  accounts_usable?: number;
  accounts_spent?: number;
}

export interface QuotaData {
  schema_version: number;
  profiles: Record<string, QuotaProfile>;
  collected_at?: number | null;
  attention_percent?: number | null;
  summary?: QuotaSummary;
}
