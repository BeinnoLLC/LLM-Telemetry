// T-24: server-only loader for analytics-data.json (Health page), mirroring
// lib/quota/load: a missing file is a null payload (legacy "nothing is shown
// rather than a guess" behaviour); a wrong schema_version is refused loudly.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { reportsDir } from "../live-feed/artifacts";
import { checkSchemaVersion } from "../home-board/schema";
import type { AnalyticsData } from "./types";

export async function loadAnalyticsData(
  dir: string = reportsDir(),
): Promise<AnalyticsData | null> {
  const file = "analytics-data.json";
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
  checkSchemaVersion(file, (parsed as AnalyticsData).schema_version);
  return parsed as AnalyticsData;
}
