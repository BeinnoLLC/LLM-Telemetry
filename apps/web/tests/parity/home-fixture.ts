import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

import { pythonSampleEnv, resolvePython } from "./python";

// Playwright compiles the config as CJS or ESM depending on the package type;
// cwd is always the repo root for both `npx playwright test -c ...` and the
// workspace npm script, so no import.meta / __dirname assumption is needed.
const CWD = process.cwd();
const REPO_ROOT = basename(CWD) === "web" ? resolve(CWD, "..", "..") : CWD;
const WEB_ROOT = join(REPO_ROOT, "apps", "web");

/** Short deterministic temp path: Chrome fails on long Unix socket paths. */
export const FIX = join(tmpdir(), "lst291-home-fixture");
const READY = join(FIX, ".ready");
const STAMP = join(FIX, ".source-stamp");
// The built page embeds these files. A stale temp fixture from an earlier
// worktree must not survive a source edit; rebuild it when their bytes change.
const SOURCE_FILES = [
  "src/llm_telemetry/web/dashboard.html",
  "src/llm_telemetry/web/js/charts.js",
  "src/llm_telemetry/web/js/views.js",
];

/** Every file the fixture copies: *.json plus sessions/ under
 * examples/reports (see ensureFixture). The stamp must cover them — the temp
 * FIX dir lives in the shared OS tmpdir across worktrees, and a stale
 * fixture once masked 14 override-origin price rows during the deepseek
 * parity fix while only the three dashboard sources changed. */
function sampleFiles(): string[] {
  const samples = join(REPO_ROOT, "examples", "reports");
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory()
        ? walk(join(dir, entry.name))
        : [join(dir, entry.name)],
    ).sort();
  return walk(samples);
}

function sourceStamp(): string {
  const hash = createHash("sha256");
  for (const file of SOURCE_FILES) hash.update(readFileSync(join(REPO_ROOT, file)));
  for (const file of sampleFiles()) hash.update(readFileSync(file));
  return hash.digest("hex");
}

// T-25 RUN A (LLMTELEMET-296): the repo sample has NO kanban-data.json, so
// both sides would only ever compare the empty state. This hand-written
// fixture (schema from collect_kanban.py:59-64 board_payload; schema_version
// stamped like collect_kanban stamp()) is written into the FIX dir before the
// Python build so one non-empty board is baked into dashboard.html's DATA and
// served to the Next page. The collected_at value is unused by the renderer.
const KANBAN_FIXTURE = {
  schema_version: 3,
  collected_at: 1790000000,
  boards: [
    {
      name: "demo",
      total: 7,
      counts: { triage: 0, todo: 1, running: 2, blocked: 0, done: 3 },
      columns: [
        { status: "triage", count: 0, tasks: [] },
        {
          status: "todo", count: 1, tasks: [
            { id: "t-1", title: "First card", status: "todo", assignee: "hermes", priority: 1 },
          ],
        },
        {
          status: "running", count: 2, tasks: [
            { id: "t-2", title: "Second card", status: "running", assignee: "", priority: null },
            { id: "t-3", title: "Third card", status: "running", assignee: "pi", priority: 3 },
          ],
        },
        { status: "blocked", count: 0, tasks: [] },
        {
          status: "done", count: 3, tasks: [
            { id: "t-4", title: "Fourth card", status: "done", assignee: "hermes", priority: null },
          ],
        },
      ],
    },
  ],
};

/** Copy the privacy-safe sample artifacts and freeze the Python page once.
 * Never writes examples/reports and never reads the live ~/.hermes reports. */
export function ensureFixture(): string {
  if (
    existsSync(READY) && existsSync(STAMP) &&
    existsSync(join(FIX, "dashboard.html")) &&
    readFileSync(STAMP, "utf8").trim() === sourceStamp()
  ) return FIX;
  rmSync(FIX, { recursive: true, force: true });
  mkdirSync(FIX, { recursive: true });
  const samples = join(REPO_ROOT, "examples", "reports");
  for (const name of readdirSync(samples)) {
    if (name.endsWith(".json")) copyFileSync(join(samples, name), join(FIX, name));
  }
  // T-25 RUN A: the hand-written non-empty kanban board (see above).
  writeFileSync(join(FIX, "kanban-data.json"), JSON.stringify(KANBAN_FIXTURE));
  cpSync(join(samples, "sessions"), join(FIX, "sessions"), { recursive: true });
  writeFileSync(
    join(FIX, "config.json"),
    JSON.stringify({ reports_dir: FIX, profiles: [] }),
  );
  const python = resolvePython(WEB_ROOT);
  if (!python) throw new Error("LLM_TELEMETRY_PARITY_PYTHON is not set");
  const built = spawnSync(
    python,
    ["-m", "llm_telemetry.build_dashboard", join(FIX, "dashboard.html")],
    {
      cwd: REPO_ROOT,
      encoding: "utf8",
      timeout: 120_000,
      // The build reads its DATA through config.reports_dir; point it at the
      // FIX copies (byte-identical to the samples) so the hand-written
      // kanban-data.json above is baked into the page's embedded DATA.
      env: { ...pythonSampleEnv(REPO_ROOT), LLM_TELEMETRY_CONFIG: join(FIX, "config.json") },
    },
  );
  if (built.status !== 0) {
    throw new Error(`fixture build failed: ${built.stderr || built.stdout}`);
  }
  if (!existsSync(join(FIX, "dashboard.html"))) {
    throw new Error("fixture build produced no dashboard.html");
  }
  writeFileSync(STAMP, sourceStamp() + "\n");
  writeFileSync(READY, "ok\n");
  return FIX;
}

/** T-21 Life/Flow use the very same frozen sample as T-20 Home. */
export function ensureLifeFlowFixture(): string {
  return ensureFixture();
}

/** lib/live-feed/cap.ts sheds the 9th concurrent stream with 503 +
 * Retry-After: 5, and the client reconnects after CAP_RETRY_MS
 * (components/home-board/useLiveHome.ts:190) — a designed, self-healing
 * shed. Parity specs run several pages against one Next server in parallel
 * workers, so a cap shed must not fail the errors-array comparison; the DOM
 * comparison still fails if the feed never delivers data. */
export function isCapShed(status: number, url: string): boolean {
  return status === 503 && url.includes("/api/events/stream");
}

/** Chrome logs every failed network response to the console ("Failed to load
 * resource: the server responded with a status of 503 …") even when the
 * response listener already exempted it, so the parity specs' console error
 * collectors need the same cap-shed filter. */
export function isCapShedMessage(text: string, url: string): boolean {
  return /status of 503\b/.test(text) && url.includes("/api/events/stream");
}

/** ?since= selects finite polling, not the capped SSE stream. Warm the Next
 * feed before Life subscribes so its first stream cannot hit the collector's
 * "warming up" 503 window. Shared with the Home parity spec. */
export async function warmNextFeed(): Promise<void> {
  const url = "http://localhost:8481/api/events/stream?since=0";
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    const response = await fetch(url);
    await response.body?.cancel();
    if (response.status !== 503) return;
    if (attempt < 20) await new Promise((ok) => setTimeout(ok, 250));
  }
  throw new Error("Next live feed still returned HTTP 503 after 20 attempts");
}
