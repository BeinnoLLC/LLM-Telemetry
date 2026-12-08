import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

/** From packages/collectors/parity/pythonProducer.ts — no hardcoded home paths. */
export function resolvePython(here: string): string | null {
  const envPy = process.env["LLM_TELEMETRY_PARITY_PYTHON"];
  if (envPy) return envPy;
  const res = spawnSync("git", ["rev-parse", "--git-common-dir"], {
    cwd: here,
    encoding: "utf8",
  });
  if (res.status !== 0 || !res.stdout.trim()) return null;
  const mainRepo = dirname(resolve(here, res.stdout.trim()));
  const python = join(mainRepo, ".venv", "bin", "python");
  return existsSync(python) ? python : null;
}

/** The one privacy-locked sample env used by Home, Life and Flow fixtures.
 * Never omit NO_COLLECT: a bare build would read the real reports dir. */
export function pythonSampleEnv(repoRoot: string): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PYTHONPATH: join(repoRoot, "src"),
    LLM_TELEMETRY_NO_COLLECT: "1",
    LLM_TELEMETRY_CONFIG: "examples/sample-config.json",
    LLM_TELEMETRY_AGENT_HOME: "examples/agent-home",
    LLM_TELEMETRY_CATALOG: "examples/reports/sample-catalog.json",
  };
}

/** The ledger row count the frozen build must embed: analytics-data.json's
 * per-profile rows, summed. The B2 readiness probe compares against it. */
export function ledgerRowCount(fixture: string): number {
  const path = join(fixture, "analytics-data.json");
  if (!existsSync(path)) return 0;
  try {
    const data = JSON.parse(readFileSync(path, "utf8")) as {
      profiles?: Record<string, { rows?: unknown[] }>;
    };
    return Object.values(data.profiles ?? {}).reduce(
      (n, p) => n + (Array.isArray(p?.rows) ? p.rows.length : 0),
      0,
    );
  } catch {
    return 0;
  }
}

/** B2 readiness probe: the oracle's port print alone does not prove it can
 * serve a BUILT page (ensureFixture may still be rebuilding, and the server
 * accepts connections the moment it binds). Fetch /dashboard.html and require
 * the embedded DATA to carry exactly the fixture's ledger row count before
 * any spec proceeds — a partial or stale page fails loudly instead of
 * timing out inside the spec's own ledger wait. */
export async function waitOracleReady(
  port: number,
  fixture: string,
  timeoutMs = 30_000,
): Promise<void> {
  const expected = ledgerRowCount(fixture);
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/dashboard.html`);
      if (res.ok) {
        const m = /DATA = (\{.*?\});/s.exec(await res.text());
        if (m) {
          const data = JSON.parse(m[1]) as {
            profiles?: Record<string, { rows?: unknown[] }>;
          };
          const rows = Object.values(data.profiles ?? {}).reduce(
            (n, p) => n + (Array.isArray(p?.rows) ? p.rows.length : 0),
            0,
          );
          if (rows === expected) return;
        }
      }
    } catch {
      // Server not accepting yet: retry until the deadline.
    }
    if (Date.now() > deadline) {
      throw new Error(`oracle not ready: ledger rows != ${expected} after ${timeoutMs}ms`);
    }
    await new Promise((ok) => setTimeout(ok, 250));
  }
}

/** Serve the frozen fixture through the real NoCacheHandler on an ephemeral
 * port. Shared by Home (T-20) and Life/Flow (T-21) parity specs. */
export function startParityOracle(
  fixture: string,
  python: string,
  repoRoot: string,
  webRoot: string,
): { child: ChildProcess; port: Promise<number> } {
  const oracle = join(webRoot, "tests", "parity", "serve_static.py");
  const child = spawn(python, [oracle, join(repoRoot, "src"), fixture], {
    cwd: webRoot,
    env: { ...process.env, PYTHONPATH: join(repoRoot, "src") },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString(); });
  const port = new Promise<number>((ok, fail) => {
    let out = "";
    const timer = setTimeout(() => fail(new Error(`oracle timeout: ${stderr}`)), 15_000);
    child.once("exit", (code) => {
      clearTimeout(timer);
      fail(new Error(`oracle exited ${code}: ${stderr}`));
    });
    child.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString();
      const match = /(\d{2,5})/.exec(out);
      if (match) {
        clearTimeout(timer);
        ok(Number(match[1]));
      }
    });
  });
  // The port promise resolves only after the readiness probe passes (B2):
  // the specs proceed to a page that can actually serve the built ledger.
  return { child, port: port.then((p) => waitOracleReady(p, fixture).then(() => p)) };
}
