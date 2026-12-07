#!/usr/bin/env node
/** Dual-run soak harness — T-28 (LLMTELEMET-299), cutover rehearsal.
 *
 *   node scripts/soak-dualrun.mjs                    one cycle, exit 0 when clean
 *   node scripts/soak-dualrun.mjs --interval 1h --cycles 24
 *
 * Each cycle runs every parity case of packages/collectors/parity (the Python
 * producer and the Node collector on the same inputs) into a SHADOW dir under
 * reports-node/shadow/cycle-<n>/ and compares the artifacts with the parity
 * harness's own normalize + structural diff (reused, not reimplemented). It also
 * records whether the raw files are byte-identical. One JSON line per cycle is
 * appended to reports-node/soak-log.jsonl:
 *   {ts, cycle, artifactsCompared, artifactsIdentical, bytesIdentical, divergences[]}
 *
 * Nothing is written to the real reports dir: the shadow dir is checked against
 * <repo>/reports and $HOME/.hermes/reports before anything runs, and
 * LLM_TELEMETRY_NODE_REPORTS_DIR is pointed at the shadow dir.
 * Requires `npm run build -w @llm-telemetry/collectors` (built on demand).
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, relative, resolve, isAbsolute } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};

function parseDuration(s) {
  const m = /^(\d+(?:\.\d+)?)(ms|s|m|h)?$/.exec(String(s));
  if (!m) throw new Error(`bad --interval: ${s}`);
  const mult = { ms: 1, s: 1e3, m: 6e4, h: 3.6e6 }[m[2] ?? "s"];
  return Math.round(Number(m[1]) * mult);
}

const outRoot = resolve(opt("--out", process.env.LLM_TELEMETRY_SOAK_DIR ?? join(repo, "reports-node")));
const intervalMs = args.includes("--interval") ? parseDuration(opt("--interval", "1h")) : 0;
const maxCycles = Number(opt("--cycles", intervalMs ? "24" : "1"));
if (!Number.isInteger(maxCycles) || maxCycles < 1) {
  console.error(`soak-dualrun: --cycles must be a positive integer (got ${opt("--cycles", "")})`);
  process.exit(2);
}
// Each cycle runs in a fresh child process: the ingest case is single-shot per
// process (analyticsStore singleton, pid-scoped db name), so reusing one process
// fails cycle 2+ with "unable to open database file".
const childCycle = args.includes("--child-cycle") ? Number(opt("--child-cycle", "0")) : 0;
const logPath = join(outRoot, "soak-log.jsonl");

const inside = (child, parent) => {
  const rel = relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
};
for (const forbidden of [join(repo, "reports"), join(homedir(), ".hermes", "reports")]) {
  if (inside(outRoot, forbidden)) {
    console.error(`soak-dualrun: refusing shadow dir inside the real reports dir (${forbidden})`);
    process.exit(2);
  }
}
process.env.LLM_TELEMETRY_NODE_REPORTS_DIR = join(outRoot, "shadow");

const parityCli = join(repo, "packages/collectors/parity/dist/parity/cli.js");
if (!existsSync(parityCli)) {
  execFileSync("npm", ["run", "build", "-w", "@llm-telemetry/collectors"], { cwd: repo, stdio: "inherit" });
}
const { runCase } = await import(pathToFileURL(parityCli).href);
const { CASES } = await import(pathToFileURL(join(dirname(parityCli), "cases.js")).href);

async function cycle(n) {
  const outBase = join(outRoot, "shadow", `cycle-${n}`);
  mkdirSync(outBase, { recursive: true });
  const root = join(repo, "packages/collectors/parity");
  let identical = 0;
  let bytesIdentical = 0;
  const divergences = [];
  for (const c of CASES) {
    let r;
    try {
      r = await runCase(c, root, { outBase, async: true });
    } catch (e) {
      r = { status: "error", diffs: [], error: String(e?.message ?? e) };
    }
    const py = join(outBase, "py", c.name, c.artifact);
    const node = join(outBase, "node", c.name, c.artifact);
    if (existsSync(py) && existsSync(node) && readFileSync(py).equals(readFileSync(node))) bytesIdentical++;
    if (r.status === "ok") identical++;
    else divergences.push({ case: c.name, artifact: c.artifact, status: r.status, error: r.error, diffs: (r.diffs ?? []).slice(0, 10) });
  }
  const line = { ts: new Date().toISOString(), cycle: n, artifactsCompared: CASES.length, artifactsIdentical: identical, bytesIdentical, divergences };
  mkdirSync(outRoot, { recursive: true });
  appendFileSync(logPath, JSON.stringify(line) + "\n");
  console.log(`soak-dualrun cycle ${n}: ${identical}/${CASES.length} identical (normalized), ${bytesIdentical} byte-identical -> ${logPath}`);
  return divergences.length === 0;
}

const crashLine = (n, error) =>
  JSON.stringify({ ts: new Date().toISOString(), cycle: n, artifactsCompared: CASES.length, artifactsIdentical: 0, bytesIdentical: 0, divergences: [{ case: "*", status: "error", error }] }) + "\n";

if (childCycle) {
  let ok = false;
  try {
    ok = await cycle(childCycle);
  } catch (e) {
    mkdirSync(outRoot, { recursive: true });
    appendFileSync(logPath, crashLine(childCycle, String(e?.message ?? e)));
    console.error(`soak-dualrun cycle ${childCycle}: crashed: ${e?.message ?? e}`);
  }
  process.exit(ok ? 0 : 1);
}

let clean = true;
for (let n = 1; n <= maxCycles; n++) {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--out", outRoot, "--child-cycle", String(n)], { cwd: repo, stdio: "inherit" });
  if (r.status !== 0) {
    clean = false;
    if (r.status === null) appendFileSync(logPath, crashLine(n, `child killed: ${r.signal ?? r.error}`));
  }
  if (n < maxCycles && intervalMs) await new Promise((r) => setTimeout(r, intervalMs));
}
process.exit(clean ? 0 : 1);
