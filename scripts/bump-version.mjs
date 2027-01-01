#!/usr/bin/env node
/**
 * SemVer + monotonic build number. Source of truth: version.json
 * Commands: show [--version-only|--build-only] | check | bump <patch|minor|major|build> | set X.Y.Z
 * Tags are manual (never pushed by this script). See README "Versioning & Releases".
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const VERSION_JSON = path.join(ROOT, "version.json");

const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function readVersion() {
  const raw = JSON.parse(fs.readFileSync(VERSION_JSON, "utf8"));
  validate(raw.version, raw.build);
  return { version: raw.version, build: raw.build };
}

function validate(version, build) {
  if (typeof version !== "string" || !SEMVER_RE.test(version)) {
    throw new Error(`invalid version "${version}" (expected MAJOR.MINOR.PATCH)`);
  }
  if (!Number.isInteger(build) || build < 1) {
    throw new Error(`invalid build "${build}" (expected a positive integer)`);
  }
}

function parseSemver(v) {
  const m = SEMVER_RE.exec(v);
  if (!m) throw new Error(`invalid semver: ${v}`);
  return { major: +m[1], minor: +m[2], patch: +m[3] };
}

function formatSemver({ major, minor, patch }) {
  return `${major}.${minor}.${patch}`;
}

function bump(version, kind) {
  const p = parseSemver(version);
  if (kind === "major") return formatSemver({ major: p.major + 1, minor: 0, patch: 0 });
  if (kind === "minor") return formatSemver({ major: p.major, minor: p.minor + 1, patch: 0 });
  if (kind === "patch") return formatSemver({ major: p.major, minor: p.minor, patch: p.patch + 1 });
  if (kind === "build") return version; // version unchanged
  throw new Error(`unknown bump kind "${kind}" (use patch|minor|major|build)`);
}

function writeText(file, content) {
  const prev = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (prev === content) return false;
  fs.writeFileSync(file, content);
  return true;
}

function replaceOnce(content, re, replacement, label) {
  if (!re.test(content)) throw new Error(`${label}: pattern not found (${re})`);
  return content.replace(re, replacement);
}

function syncAll(state) {
  const { version, build } = state;
  const changed = [];

  // 1. version.json (canonical)
  if (writeText(VERSION_JSON, JSON.stringify({ version, build }, null, 2) + "\n")) changed.push("version.json");

  // 2. pyproject.toml
  {
    const file = path.join(ROOT, "pyproject.toml");
    let s = fs.readFileSync(file, "utf8");
    s = replaceOnce(s, /^version\s*=\s*"[^"]+"/m, `version = "${version}"`, "pyproject.toml");
    if (writeText(file, s)) changed.push("pyproject.toml");
  }

  // 3. src/llm_telemetry/__init__.py
  {
    const file = path.join(ROOT, "src/llm_telemetry/__init__.py");
    let s = fs.readFileSync(file, "utf8");
    s = replaceOnce(s, /^__version__\s*=\s*"[^"]+"/m, `__version__ = "${version}"`, "__init__.py __version__");
    if (/^BUILD\s*=/m.test(s)) {
      s = replaceOnce(s, /^BUILD\s*=\s*\d+/m, `BUILD = ${build}`, "__init__.py BUILD");
    } else {
      // Insert BUILD right after __version__.
      s = replaceOnce(s, /^(__version__\s*=\s*"[^"]+")/m, `$1\nBUILD = ${build}`, "__init__.py BUILD insert");
    }
    if (writeText(file, s)) changed.push("src/llm_telemetry/__init__.py");
  }

  // 4. package.json files (root + apps/web + packages/collectors)
  for (const rel of ["package.json", "apps/web/package.json", "packages/collectors/package.json"]) {
    const file = path.join(ROOT, rel);
    const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
    if (pkg.version !== version) {
      pkg.version = version;
      if (writeText(file, JSON.stringify(pkg, null, 2) + "\n")) changed.push(rel);
    }
  }

  // 4b. package-lock.json (root) — keep lockfile version in sync.
  {
    const file = path.join(ROOT, "package-lock.json");
    if (fs.existsSync(file)) {
      const lock = JSON.parse(fs.readFileSync(file, "utf8"));
      let touched = false;
      if (lock.version !== version) { lock.version = version; touched = true; }
      if (lock.packages && lock.packages[""]) {
        if (lock.packages[""].version !== version) { lock.packages[""].version = version; touched = true; }
      }
      // workspace package entries
      for (const key of ["apps/web", "packages/collectors"]) {
        if (lock.packages && lock.packages[key] && lock.packages[key].version !== version) {
          lock.packages[key].version = version; touched = true;
        }
      }
      if (touched) {
        if (writeText(file, JSON.stringify(lock, null, 2) + "\n")) changed.push("package-lock.json");
      }
    }
  }

  // 5. apps/web/lib/version.ts — generated constant (build-time / bundler-inlined).
  {
    const file = path.join(ROOT, "apps/web/lib/version.ts");
    const content = `// Generated from version.json by scripts/bump-version.mjs. Do not hand-edit.\n` +
      `export const APP_VERSION = ${JSON.stringify(version)} as const;\n` +
      `export const APP_BUILD = ${build} as const;\n`;
    if (writeText(file, content)) changed.push("apps/web/lib/version.ts");
  }

  return changed;
}

function readPyVersion() {
  const s = fs.readFileSync(path.join(ROOT, "pyproject.toml"), "utf8");
  const m = s.match(/^version\s*=\s*"([^"]+)"/m);
  return m ? m[1] : null;
}
function readPyInit() {
  const s = fs.readFileSync(path.join(ROOT, "src/llm_telemetry/__init__.py"), "utf8");
  const v = s.match(/^__version__\s*=\s*"([^"]+)"/m);
  const b = s.match(/^BUILD\s*=\s*(\d+)/m);
  return { version: v ? v[1] : null, build: b ? Number(b[1]) : null };
}
function readPkg(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")).version;
}
function readGeneratedWeb() {
  const file = path.join(ROOT, "apps/web/lib/version.ts");
  if (!fs.existsSync(file)) return { version: null, build: null };
  const s = fs.readFileSync(file, "utf8");
  const v = s.match(/APP_VERSION\s*=\s*"([^"]+)"/);
  const b = s.match(/APP_BUILD\s*=\s*(\d+)/);
  return { version: v ? v[1] : null, build: b ? Number(b[1]) : null };
}

function check() {
  const errors = [];
  let canon;
  try {
    canon = readVersion();
  } catch (e) {
    errors.push(`version.json: ${e.message}`);
    return errors;
  }
  const { version, build } = canon;
  const py = readPyVersion();
  if (py !== version) errors.push(`pyproject.toml version "${py}" != canonical "${version}"`);
  const init = readPyInit();
  if (init.version !== version) errors.push(`__init__.__version__ "${init.version}" != canonical "${version}"`);
  if (init.build !== build) errors.push(`__init__.BUILD ${init.build} != canonical ${build}`);
  for (const rel of ["package.json", "apps/web/package.json", "packages/collectors/package.json"]) {
    const pv = readPkg(rel);
    if (pv !== version) errors.push(`${rel} version "${pv}" != canonical "${version}"`);
  }
  // package-lock.json
  const lockPath = path.join(ROOT, "package-lock.json");
  if (fs.existsSync(lockPath)) {
    const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    if (lock.version !== version) errors.push(`package-lock.json version "${lock.version}" != canonical "${version}"`);
    const rootPkg = lock.packages?.[""];
    if (rootPkg && rootPkg.version !== version) errors.push(`package-lock.json packages[""] version "${rootPkg.version}" != canonical "${version}"`);
    for (const key of ["apps/web", "packages/collectors"]) {
      const ws = lock.packages?.[key];
      if (ws && ws.version !== version) errors.push(`package-lock.json packages["${key}"] version "${ws.version}" != canonical "${version}"`);
    }
  }
  const gen = readGeneratedWeb();
  if (gen.version !== version) errors.push(`apps/web/lib/version.ts APP_VERSION "${gen.version}" != canonical "${version}"`);
  if (gen.build !== build) errors.push(`apps/web/lib/version.ts APP_BUILD ${gen.build} != canonical ${build}`);
  return errors;
}

function main(argv) {
  const [cmd, arg, arg2] = argv;
  if (!cmd || cmd === "show") {
    const s = readVersion();
    if (arg === "--version-only") console.log(s.version);
    else if (arg === "--build-only") console.log(String(s.build));
    else console.log(`${s.version}+build.${s.build}`);
    return;
  }
  if (cmd === "check") {
    const errs = check();
    if (errs.length) {
      console.error("version check FAILED:");
      for (const e of errs) console.error(`  - ${e}`);
      process.exit(1);
    }
    const s = readVersion();
    console.log(`version check OK: ${s.version} (build ${s.build})`);
    return;
  }
  if (cmd === "bump") {
    const kind = arg;
    if (!["patch", "minor", "major", "build"].includes(kind)) {
      throw new Error(`usage: bump-version.mjs bump <patch|minor|major|build>`);
    }
    const cur = readVersion();
    const next = { version: bump(cur.version, kind), build: cur.build + 1 };
    validate(next.version, next.build);
    const changed = syncAll(next);
    console.log(`bumped ${kind}: ${cur.version}+build.${cur.build} -> ${next.version}+build.${next.build}`);
    for (const f of changed) console.log(`  updated ${f}`);
    return;
  }
  if (cmd === "set") {
    if (!arg || !SEMVER_RE.test(arg)) throw new Error(`usage: bump-version.mjs set X.Y.Z`);
    const cur = readVersion();
    const next = { version: arg, build: cur.build + 1 };
    const changed = syncAll(next);
    console.log(`set version: ${cur.version}+build.${cur.build} -> ${next.version}+build.${next.build}`);
    for (const f of changed) console.log(`  updated ${f}`);
    return;
  }
  throw new Error(`unknown command "${cmd}" (use show|check|bump|set)`);
}

try {
  main(process.argv.slice(2));
} catch (e) {
  console.error(`bump-version: ${e.message}`);
  process.exit(2);
}
