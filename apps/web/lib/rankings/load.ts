// T-24: server-only loader for rankings-data.json, mirroring lib/router/load.
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { reportsDir } from "../live-feed/artifacts";
import { checkSchemaVersion } from "../home-board/schema";
import type { RankingsData } from "./types";

export async function loadRankingsData(
  dir: string = reportsDir(),
): Promise<RankingsData | null> {
  const file = "rankings-data.json";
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
  checkSchemaVersion(file, (parsed as RankingsData).schema_version);
  return parsed as RankingsData;
}
