// T-25 RUN A (LLMTELEMET-296): server-only loaders for the Orchestration and
// Kanban views. Both artifacts are already on the static-served allowlist
// (lib/api/reports.ts DATA_ARTIFACTS), so no allowlist edit is needed; these
// loaders read the files directly like lib/health/load (T-24 pattern).
//
// Missing data stays missing: the Python page renders its own empty state
// rather than a guessed board (build_dashboard.py embeds empty shapes), and so
// does the port. A stale schema_version is refused loudly, matching
// build_dashboard.py _load_versioned/_load_versioned_opt.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { checkSchemaVersion, EXPECTED_SCHEMA_VERSION } from "../home-board/schema";
import { reportsDir } from "../live-feed/artifacts";
import { loadAnalyticsData } from "../health/load";
import type { KanbanData, OrchestrationData } from "./types";

const EMPTY_ORCHESTRATION: OrchestrationData = { nodes: [], edges: [] };

/** analytics-data.json `orchestration` key (build_dashboard.py:70 falls back
 * to `{nodes:[],edges:[]}`; the renderer then shows the empty card). */
export async function loadOrchestration(
  dir: string = reportsDir(),
): Promise<OrchestrationData> {
  const analytics = await loadAnalyticsData(dir);
  // analytics-data.json is a wide bag of keys; orchestration is one of them
  // (collect_analytics.py:930), absent on older payloads.
  const orchestration = (analytics as { orchestration?: unknown } | null)?.orchestration;
  if (!orchestration || typeof orchestration !== "object") return EMPTY_ORCHESTRATION;
  return orchestration as OrchestrationData;
}

/** kanban-data.json (collect_kanban.py). Absent file → empty payload, exactly
 * like build_dashboard.py:74 embedding `{boards:[], collected_at}`. */
export async function loadKanbanData(
  dir: string = reportsDir(),
): Promise<KanbanData | null> {
  const file = "kanban-data.json";
  let text: string;
  try {
    text = await readFile(join(dir, file), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { schema_version: EXPECTED_SCHEMA_VERSION, boards: [], collected_at: null };
    }
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`${file}: invalid JSON (${String(error)})`);
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${file}: expected a JSON object payload`);
  }
  checkSchemaVersion(file, (parsed as KanbanData).schema_version);
  return parsed as KanbanData;
}
