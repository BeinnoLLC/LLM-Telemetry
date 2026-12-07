// @vitest-environment node
// T-26 (LLMTELEMET-297): the leak gate runs on the Node side.
//
// `scripts/check-leaks.mjs` is the Node port of examples/check_no_leaks.py —
// same regex table, same IP allowlist, same committed roots (examples/reports,
// tests/fixtures/golden, src/llm_telemetry/schema), plus the collector fixtures
// and, when a build exists, apps/web/.next output. The gate protects a PUBLIC
// repo, so a gate that silently stops running is worse than a failing one:
// everything here fails loudly except a scanned directory that genuinely does
// not exist yet (build output).
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const repoRoot = dirname(
  dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url))))),
);
const script = join(repoRoot, "scripts", "check-leaks.mjs");

type Finding = [string, string, string];

interface Gate {
  checkLeaks: (options?: { roots?: unknown[]; maxListed?: number }) => {
    findings: Finding[];
    examined: number;
  };
  ALLOWED_IPS: Set<string>;
  PATTERNS: [RegExp, string][];
}

let gate: Gate | undefined;

async function loadGate(): Promise<Gate> {
  if (!gate) {
    gate = (await import(pathToFileURL(script).href)) as unknown as Gate;
  }
  return gate;
}

const scratchDirs: string[] = [];

function makeRoot(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "leak-gate-"));
  scratchDirs.push(dir);
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), body, "utf8");
  }
  return dir;
}

afterAll(() => {
  for (const dir of scratchDirs) rmSync(dir, { recursive: true, force: true });
});

describe("scripts/check-leaks.mjs", () => {
  it("is committed and executable by node", () => {
    // Loud, not a skip: a missing port is exactly the regression this guards.
    const probe = spawnSync(process.execPath, ["--check", script], { encoding: "utf8" });
    expect(probe.stderr, probe.stderr).not.toMatch(/MODULE_NOT_FOUND|Cannot find module/);
    expect(probe.status, `node --check failed: ${probe.stderr}`).toBe(0);
  });

  it("passes clean on the committed samples, fixtures and schemas", () => {
    const run = spawnSync(process.execPath, [script], {
      cwd: repoRoot,
      encoding: "utf8",
      timeout: 120_000,
    });
    // spawn itself failing (ENOENT, crash) must not read as a pass.
    expect(run.error).toBeUndefined();
    const detail = `stdout:\n${run.stdout}\nstderr:\n${run.stderr}`;
    expect(run.status, detail).toBe(0);
    expect(run.stdout).toContain("leak check passed");
    expect(run.stdout).not.toContain("LEAK CHECK FAILED");
    expect(run.stderr.trim()).toBe("");
  });

  it("scans a non-trivial number of committed files (not a vacuous pass)", () => {
    const { findings, examined } = spawnChecked();
    expect(findings).toBe(0);
    // examples/reports + golden + schema + collector fixtures alone are 25+.
    expect(examined).toBeGreaterThanOrEqual(20);
  });

  it("flags a LAN IP, a bearer token and an API key in a payload", async () => {
    const { checkLeaks } = await loadGate();
    const dir = makeRoot({
      "leaky.json": JSON.stringify({
        sample: true,
        health: [{ last_msg: "connect failed to 10.0.0.7:8477" }],
        headers: { auth: "Bearer abcdefghijklmnopqrstuvwx" },
        key: "sk-abcdefghijklmnop1234",
        email: "someone@hazemhagrass.dev",
        fine: "127.0.0.1 is a synthetic dead endpoint",
      }),
    });
    const root = { dir: relative(repoRoot, dir), sample: true, tracked: false, recursive: true };
    const { findings } = checkLeaks({ roots: [root] });
    const messages = findings.map(([, , message]) => message).join("\n");
    expect(messages).toMatch(/private\/LAN IP address: 10\.0\.0\.7/);
    expect(messages).toMatch(/bearer token/);
    expect(messages).toMatch(/API key/);
    expect(messages).toMatch(/author username/);
    // The allowlist must keep loopback out, or the gate fights the sample data.
    expect(messages).not.toMatch(/127\.0\.0\.1/);
  });

  it("exits 1 and lists violations from the CLI path", async () => {
    const dir = makeRoot({
      "leaky.html": "<p>host 192.168.1.11 profile Beinno</p>",
    });
    const program = [
      `const gate = await import(${JSON.stringify(pathToFileURL(script).href)});`,
      `const root = ${JSON.stringify({ dir: relative(repoRoot, dir), sample: false, tracked: false })};`,
      "process.exit(gate.run({ roots: [root] }));",
    ].join("\n");
    const outcome = spawnSync(process.execPath, ["--input-type=module", "-e", program], {
      cwd: repoRoot,
      encoding: "utf8",
    });
    expect(outcome.status, outcome.stdout + outcome.stderr).toBe(1);
    expect(outcome.stdout).toMatch(/LEAK CHECK FAILED — \d+ finding\(s\)/);
    expect(outcome.stdout).toMatch(/private\/LAN IP address: 192\.168\.1\.11/);
    expect(outcome.stdout).toMatch(/real profile name: Beinno/);
  });

  it("requires `sample: true` on a payload root", async () => {
    const { checkLeaks } = await loadGate();
    const dir = makeRoot({ "unmarked.json": JSON.stringify({ value: 1 }) });
    const { findings } = checkLeaks({
      roots: [{ dir: relative(repoRoot, dir), sample: true, tracked: false }],
    });
    expect(findings.map(([, path, message]) => `${path} ${message}`)).toContainEqual(
      expect.stringContaining("missing `sample: true` marker"),
    );
  });

  it("scans schema keys, not only values", async () => {
    const { checkLeaks } = await loadGate();
    const dir = makeRoot({
      "live.schema.json": JSON.stringify({
        properties: { "accounts/fireworks/models/hazemhagrass": { type: "string" } },
      }),
    });
    const { findings } = checkLeaks({
      roots: [{ dir: relative(repoRoot, dir), sample: false, keys: true, tracked: false }],
    });
    expect(findings.map(([, , message]) => message).join("\n")).toMatch(
      /author username in a schema key/,
    );
  });

  it("treats a missing required root as a failure, and a missing build root as quiet", async () => {
    const { checkLeaks } = await loadGate();
    const missing = "packages/collectors/__no_such_fixtures_dir__";
    expect(checkLeaks({ roots: [{ dir: missing, sample: true, tracked: true }] }).findings).toEqual([
      [`${missing}/`, "-", "scanned root is missing"],
    ]);
    expect(
      checkLeaks({ roots: [{ dir: missing, sample: true, tracked: true, optional: true }] }).findings,
    ).toEqual([]);
  });

  it("only scans tracked files under committed roots", async () => {
    // examples/reports also holds gitignored local artifacts (pricing-cache).
    // Content rules must still apply to tracked files, but an untracked file
    // in a committed root is invisible to the gate — and the gate must not
    // claim it examined it.
    const { checkLeaks } = await loadGate();
    const { examined } = checkLeaks({ roots: [{ dir: "examples/reports/sessions", sample: true, tracked: true, recursive: true }] });
    // sessions/work/sess_sample_slow1.json is the one tracked file there.
    expect(examined).toBe(1);
  });
});

/** Run the script and read the examined-file count from its summary line. */
function spawnChecked(): { findings: number; examined: number } {
  const run = spawnSync(process.execPath, [script], { cwd: repoRoot, encoding: "utf8" });
  expect(run.status, run.stdout + run.stderr).toBe(0);
  const match = /leak check passed — (\d+)/.exec(run.stdout);
  expect(match, run.stdout).not.toBeNull();
  return { findings: 0, examined: Number(match?.[1]) };
}
