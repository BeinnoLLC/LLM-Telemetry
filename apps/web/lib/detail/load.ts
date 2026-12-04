// T-25 RUN A: profile-level accessors for the Detail view. The artifact read
// itself is the shared T-24 loader (lib/health/load.loadAnalyticsData) and
// scope resolution is the shared resolveScope (lib/health/merge) — the
// Detail page must not keep second copies of either.
import type { CtxPayload, HeatCell, TreeNode } from "./types";

/** profile.heatmap cells as the legacy page receives them. */
export const profileHeatmap = (p: unknown): HeatCell[] =>
  (p as { heatmap?: HeatCell[] } | null | undefined)?.heatmap ?? [];

/** profile.sessions_tree roots. */
export const profileTree = (p: unknown): TreeNode[] =>
  (p as { sessions_tree?: TreeNode[] } | null | undefined)?.sessions_tree ?? [];

/** profile.context payload. */
export const profileContext = (p: unknown): CtxPayload | undefined =>
  (p as { context?: CtxPayload } | null | undefined)?.context;
