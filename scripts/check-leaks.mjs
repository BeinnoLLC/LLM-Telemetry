#!/usr/bin/env node
/**
 * Fail if the committed sample payloads or the built output contain anything
 * identifying.
 *
 * Node port of `examples/check_no_leaks.py` (T-26 / LLMTELEMET-297, plan §4):
 * same regex table, same allowlist, same three committed roots, plus the
 * collector fixtures and the Next.js build output, which the Python gate never
 * looked at because it predates `apps/web` and `packages/collectors`.
 *
 * Why this exists (kept from the original header): this repo is public and
 * examples/reports/ IS committed so a fresh clone renders a populated
 * dashboard. That makes the sample the one place where real telemetry could
 * escape. A manual eyeball missed a LAN IP once already — in
 * `health[].last_msg`, a second copy of a failure string whose `msg` twin was
 * scrubbed. The schemas are derived from a real payload, so their property
 * names are data too (the first draft shipped real model ids as keys).
 *
 * Usage: node scripts/check-leaks.mjs
 * Exit:  0 clean, 1 any finding or an unreadable scanned file.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Anything that identifies a real person, host or workspace.
 *
 * 127.0.0.1 is explicitly allowed: it is a synthetic dead endpoint used to
 * demonstrate the failure panel. 127.0.0.1 / 0.0.0.0 are allowed: loopback and
 * bind-any are not anyone's real host. Matching them is the job of an explicit
 * allowlist, not of a lookbehind (`(?<!127\.0\.0\.)` fails on "127.0.0.1"
 * itself — the prefix is the match).
 */
export const ALLOWED_IPS = new Set(["127.0.0.1", "0.0.0.0", "255.255.255.255", "8.8.8.8"]);

/**
 * Real dotted quads only: every octet 0-255, and not a slice of a longer run of
 * dotted numbers. Inlined SVG path data is full of "2.774.868.86"-style
 * coordinate runs that a naive \d{1,3} pattern reports as addresses.
 */
const OCTET = "(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)";
export const IP_RE = new RegExp(`(?<![\\d.])(?:${OCTET}\\.){3}${OCTET}(?!\\d|\\.\\d)`, "g");

/** Identity patterns, verbatim from examples/check_no_leaks.py. */
export const PATTERNS = [
  [/llmstudio/, "internal hostname"],
  [/hazemhagrass/, "author username"],
  [/\bBeinno\b/, "real profile name"],
  [/\bPixelVent\b/, "real profile name"],
  [/sk-[A-Za-z0-9_-]{16,}/, "API key"],
  [/gh[pousr]_[A-Za-z0-9]{20,}/, "GitHub token"],
  [/Bearer\s+[A-Za-z0-9._-]{20,}/, "bearer token"],
];

/**
 * Scanned roots.
 *
 * - `sample: true`  — a payload that must carry `sample: true` (a real payload
 *                     committed by accident must not look like a sample).
 * - `sample: false` — content rules still apply, the marker is not required
 *                     (collector fixtures are partial hand-written samples, and
 *                     a schema is not a payload).
 * - `keys: true`    — object *keys* are scanned too (schema property names).
 * - `tracked: true` — only files git would publish are scanned; untracked local
 *                     artifacts cannot leak and produced false "missing sample
 *                     marker" failures the CI never sees. Content rules still
 *                     apply to any tracked file, so a committed payload that
 *                     loses its marker is still caught.
 * - `optional: true` — a root that legitimately does not exist yet (build
 *                      output) is skipped quietly; a missing committed root
 *                      never is.
 */
const ROOTS = [
  { dir: "examples/reports", sample: true, tracked: true, recursive: true },
  { dir: "tests/fixtures/golden", sample: true, tracked: true, recursive: true },
  { dir: "src/llm_telemetry/schema", sample: false, keys: true, tracked: true, recursive: true },
  // T-26: the Node collectors ship the same scrubbed payloads as fixtures.
  { dir: "packages/collectors/parity/fixtures", sample: false, tracked: true, recursive: true },
  { dir: "packages/collectors/tests/fixtures", sample: false, tracked: true, recursive: true, optional: true },
  // T-26: what `next build` emits. Untracked by design (gitignored), so the
  // tracked filter does not apply; text rules only.
  { dir: "apps/web/.next/static", sample: false, tracked: false, recursive: true, optional: true, extnames: [".js", ".css"] },
  { dir: "apps/web/.next/server/app", sample: false, tracked: false, recursive: true, optional: true, extnames: [".html"] },
  // A static export (`next build && next export`-style output) if one is configured.
  { dir: "apps/web/out", sample: false, tracked: false, recursive: true, optional: true, extnames: [".js", ".css", ".html"] },
];

const TEXT_EXTENSIONS = new Set([".json", ".html", ".htm", ".js", ".mjs", ".cjs", ".css", ".txt", ".map"]);

/** IPs in the text that are not in the allowlist. */
export function badIps(text) {
  return [...text.matchAll(IP_RE)].map((m) => m[0]).filter((ip) => !ALLOWED_IPS.has(ip));
}

function isTracked(absPath) {
  try {
    execFileSync("git", ["ls-files", "--error-unmatch", relative(REPO_ROOT, absPath)], {
      cwd: REPO_ROOT,
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

function listFiles(dir, recursive, extnames) {
  const out = [];
  const walk = (current) => {
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch (err) {
      throw new Error(`cannot read ${relative(REPO_ROOT, current)}: ${err.message}`);
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name === "node_modules" || entry.name === ".git") continue;
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        if (recursive) walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      const ext = extname(entry.name).toLowerCase();
      if (extnames && !extnames.includes(ext)) continue;
      if (!TEXT_EXTENSIONS.has(ext)) continue;
      out.push(full);
    }
  };
  walk(dir);
  return out;
}

/** Yield [path, string] for every string value in the document. */
function* walkValues(node, path = "") {
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) yield* walkValues(node[i], `${path}[${i}]`);
  } else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) yield* walkValues(value, `${path}.${key}`);
  } else if (typeof node === "string") {
    yield [path, node];
  }
}

/** Yield [path, key] for every object key, since a schema's keys are data. */
function* walkKeys(node, path = "") {
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) yield* walkKeys(node[i], `${path}[${i}]`);
  } else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      yield [`${path}.${key}`, key];
      yield* walkKeys(value, `${path}.${key}`);
    }
  }
}

const clip = (value) => value.slice(0, 80);

function scanJson(text, relName, root, findings) {
  let doc;
  try {
    doc = JSON.parse(text);
  } catch (err) {
    findings.push([relName, "-", `invalid JSON: ${err.message}`]);
    return;
  }
  if (root.sample && !(doc && typeof doc === "object" && !Array.isArray(doc) && doc.sample)) {
    findings.push([relName, "$.sample", "missing `sample: true` marker"]);
  }
  if (root.keys) {
    for (const [path, name] of walkKeys(doc)) {
      for (const [re, label] of PATTERNS) {
        if (re.test(name)) findings.push([relName, path, `${label} in a schema key: ${clip(name)}`]);
      }
      for (const ip of badIps(name)) {
        findings.push([relName, path, `private/LAN IP in a schema key: ${ip}`]);
      }
    }
  }
  for (const [path, value] of walkValues(doc)) {
    for (const [re, label] of PATTERNS) {
      if (re.test(value)) findings.push([relName, path, `${label}: ${clip(value)}`]);
    }
    for (const ip of badIps(value)) {
      findings.push([relName, path, `private/LAN IP address: ${ip}`]);
    }
  }
}

function scanText(text, relName, findings) {
  for (const [re, label] of PATTERNS) {
    const match = text.match(re);
    if (match) findings.push([relName, "-", `${label}: ${clip(match[0])}`]);
  }
  for (const ip of [...new Set(badIps(text))].sort()) {
    findings.push([relName, "-", `private/LAN IP address: ${ip}`]);
  }
}

/**
 * Scan one root. Returns the number of files examined.
 * A missing non-optional root is a finding, never a silent pass.
 */
export function scanRoot(root, findings) {
  const abs = join(REPO_ROOT, root.dir);
  if (!existsSync(abs) || !statSync(abs).isDirectory()) {
    if (root.optional) return 0;
    findings.push([`${root.dir}/`, "-", "scanned root is missing"]);
    return 0;
  }
  let examined = 0;
  for (const full of listFiles(abs, root.recursive, root.extnames)) {
    if (root.tracked && !isTracked(full)) continue;
    const relName = relative(REPO_ROOT, full);
    const text = readFileSync(full, "utf8");
    examined += 1;
    if (extname(full).toLowerCase() === ".json") {
      scanJson(text, relName, root, findings);
    } else {
      scanText(text, relName, findings);
    }
  }
  return examined;
}

export function checkLeaks({ roots = ROOTS } = {}) {
  const findings = [];
  let examined = 0;
  for (const root of roots) examined += scanRoot(root, findings);
  return { findings, examined };
}

/** Print a run's result in the Python gate's style; returns the exit code. */
export function report({ findings, examined }, maxListed = 40) {
  if (findings.length > 0) {
    console.log(`LEAK CHECK FAILED — ${findings.length} finding(s):\n`);
    for (const [name, path, message] of findings.slice(0, maxListed)) {
      console.log(`  ${name}  ${path}\n      ${message}`);
    }
    if (findings.length > maxListed) {
      console.log(`  ... and ${findings.length - maxListed} more`);
    }
    return 1;
  }
  console.log(
    `leak check passed — ${examined} sample/fixture/schema/build file(s) carry nothing identifying`,
  );
  return 0;
}

/** Run the gate over `roots` (default: the committed roots + build output). */
export function run(options = {}) {
  return report(checkLeaks(options));
}

function main() {
  try {
    return run();
  } catch (err) {
    process.stderr.write(`LEAK CHECK COULD NOT RUN — ${err.message}\n`);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
