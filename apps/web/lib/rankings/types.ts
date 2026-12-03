// T-24: types for rankings-data.json (collect_rankings.py). Shape documented
// in views.js:3525-3530 — the same JSON the standalone OpenRouter page used.
export interface RankingsRow {
  rank: number;
  model: string;
  tokens: number;
  share: number;
  trend: number | null;
}

export interface RankingsOther {
  tokens: number;
  share: number;
  models: number;
}

export interface RankingsWindow {
  days: number;
  start: string;
  end: string;
  total: number;
  top: RankingsRow[];
  other?: RankingsOther;
}

export interface RankingsLastError {
  reason?: string;
  at?: string;
  // the collector's raw message, when it carries more than the reason label
  detail?: string;
}

export interface RankingsData {
  schema_version: number;
  status: string;
  source?: string;
  as_of?: string;
  fetched_at?: string;
  detail?: string;
  last_error?: RankingsLastError;
  attribution?: { url?: string };
  views?: Record<string, RankingsWindow | undefined>;
}
