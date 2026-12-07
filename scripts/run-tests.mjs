#!/usr/bin/env node
// T-26 Run G (LLMTELEMET-297): one-command successor to tests/run-all.js.
// Runs, in order: apps/web vitest, apps/web parity, the leak gate, then the
// Python pytest suite. Prints rc and wall time per section; stops at the first
// failing section unless --keep-going is given. Exit 1 if any section failed.
// Usage: node scripts/run-tests.mjs [--keep-going]
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const web = join(root, "apps/web");
const keepGoing = process.argv.includes("--keep-going");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

// The venv may live in the checkout or, for a .worktrees/<id> checkout, in
// the primary project root two levels up.
const venvPython = [join(root, ".venv/bin/python"), join(root, "../../.venv/bin/python")].find(existsSync);
const python = process.env.LLM_TELEMETRY_PARITY_PYTHON ?? venvPython ?? "python3";
const env = {
  ...process.env,
  LLM_TELEMETRY_PARITY_PYTHON: python,
  PYTHONPATH: [join(root, "src"), process.env.PYTHONPATH].filter(Boolean).join(":"),
};

const sections = [
  { name: "apps/web vitest", cmd: npm, args: ["run", "test"], cwd: web },
  { name: "apps/web test:parity", cmd: npm, args: ["run", "test:parity"], cwd: web },
  { name: "leak gate", cmd: process.execPath, args: ["scripts/check-leaks.mjs"], cwd: root },
  { name: "pytest", cmd: python, args: ["-m", "pytest", "-q", "tests"], cwd: root },
];

const results = [];
for (const s of sections) {
  console.log(`\n=== ${s.name}: ${s.cmd === process.execPath ? "node" : s.cmd} ${s.args.join(" ")} (cwd ${s.cwd === root ? "." : "apps/web"})`);
  const t0 = Date.now();
  const r = spawnSync(s.cmd, s.args, { cwd: s.cwd, env, stdio: "inherit" });
  const rc = r.status ?? 1;
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (r.error) console.error(`${s.name}: ${r.error.message}`);
  results.push({ name: s.name, rc, secs });
  console.log(`=== ${s.name}: rc=${rc} ${secs}s`);
  if (rc !== 0 && !keepGoing) break;
}

console.log("\nsummary");
for (const r of results) console.log(`  ${r.rc === 0 ? "PASS" : "FAIL"}  rc=${r.rc}  ${r.secs.padStart(6)}s  ${r.name}`);
const skipped = sections.slice(results.length).map((s) => s.name);
if (skipped.length) console.log(`  not run (stopped at first failure): ${skipped.join(", ")}`);
const failed = results.filter((r) => r.rc !== 0);
console.log(failed.length ? `FAILED: ${failed.map((r) => r.name).join(", ")}` : "all sections passed");
process.exit(failed.length || skipped.length ? 1 : 0);
