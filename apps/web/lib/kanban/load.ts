// T-25 RUN A (LLMTELEMET-296): server-only loader for kanban-data.json
// (collect_kanban.py board_payloads, schema_version stamped by schema.stamp),
// mirroring lib/health/load: a missing file is a null payload (legacy
// "nothing is shown rather than a guess"); a wrong schema_version is refused.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { reportsDir } from "../live-feed/artifacts";
import { checkSchemaVersion } from "../home-board/schema";
import type { KanbanData } from "./types";

export async function loadKanbanData(
  dir: string = reportsDir(),
): Promise<KanbanData | null> {
  const file = "kanban-data.json";
  let text: string;
  try {
    text = await readFile(join(dir, file), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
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
