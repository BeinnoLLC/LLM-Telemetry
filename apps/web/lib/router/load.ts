// T-24: server-only loader for router-data.json, mirroring the T-22
// usage-cost loader: no network, no collectors; a missing file is null, a
// wrong schema_version is refused loudly (home-board/schema's boot guard).
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { reportsDir } from "../live-feed/artifacts";
import { checkSchemaVersion } from "../home-board/schema";
import type { RouterData } from "./types";

export async function loadRouterData(
  dir: string = reportsDir(),
): Promise<RouterData | null> {
  const file = "router-data.json";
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
  checkSchemaVersion(file, (parsed as RouterData).schema_version);
  return parsed as RouterData;
}
