// T-25 RUN A: shapes the Detail view reads from analytics-data.json. The
// heatmap cells, sessions tree and context payload are produced by
// collect_analytics.py (lines 792, 851) and context_compaction.py
// build_context(); the collector shapes are mirrored here, not invented.
import type { JsonRecord, NumLike } from "../home-board/types";

/** One pre-aggregated day row: date, provider, base_url, model, calls. */
export interface HeatCell extends JsonRecord {
  d?: string;
  p?: string;
  url?: string;
  m?: string;
  v?: NumLike;
}

/** One node of sessions_tree (roll-up node: itself + every descendant). */
export interface TreeNode extends JsonRecord {
  id?: string;
  title?: string;
  source?: string;
  model?: string;
  started?: NumLike;
  ended?: NumLike;
  tok?: NumLike;
  cost?: NumLike;
  cost_is_actual?: boolean;
  end_reason?: string;
  child_count?: NumLike;
  failed_child_count?: NumLike;
  children?: TreeNode[];
}

/** One compaction event inside a session series. */
export interface CtxCompaction extends JsonRecord {
  ts?: NumLike;
  before?: NumLike;
  after?: NumLike;
  yield_tok?: NumLike;
  ineffective?: boolean;
}

/** One session's context series: [[ts, ctx_tokens], ...] plus compactions. */
export interface CtxSession extends JsonRecord {
  id?: string;
  series?: Array<[NumLike, NumLike]>;
  compactions?: CtxCompaction[];
}

/** Reasoning-token row, already grouped per model by the collector. */
export interface CtxReasoningRow extends JsonRecord {
  model?: string;
  reasoning_tokens?: NumLike;
  output_tokens?: NumLike;
  share?: NumLike;
}

/** A session currently under a compaction-failure cooldown. */
export interface CtxCooldown extends JsonRecord {
  id?: string;
  title?: string;
  cooldown_until?: NumLike;
  error_head?: string;
}

/** The p["context"] payload (context_compaction.py build_context()). */
export interface CtxPayload extends JsonRecord {
  sessions?: CtxSession[];
  reasoning_by_model?: CtxReasoningRow[];
  cooldowns?: CtxCooldown[];
}

/** The per-model table row the Detail page derives from ledger rows. */
export interface ModelTableRow {
  model: string;
  provider: string;
  calls: number;
  inp: number;
  outp: number;
  cache: number;
  up: number;
  down: number;
  est: number;
  local: boolean;
  freetier: boolean;
  priced: boolean;
  tasks: string[];
}
