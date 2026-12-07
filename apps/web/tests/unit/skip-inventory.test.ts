// T-26 Run G (LLMTELEMET-297): skip guard, the vitest form of the run-all.js
// "a suite cannot silently stop asserting" guarantee. Every it.skip/test.skip
// and it.fails/test.fails under tests/unit must sit directly under a comment
// (or carry a trailing one) with "skip-reason:" and the legacy file it ports
// (tests/<name>.js or .py). Add a new skip without both and this file fails.
// SKIP_INVENTORY_DIR points the scan at another tree (used to prove the guard).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import { describe, expect, it } from "vitest";

const ROOT = process.env.SKIP_INVENTORY_DIR ?? resolve(process.cwd(), "tests/unit");
const SELF = "skip-inventory.test.ts";
const CALL = new RegExp("\\b(it|test)\\.(" + ["skip", "fails"].join("|") + ")\\(");
const LEGACY = /tests\/[\w./-]+\.(js|py)\b/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === "node_modules" ? [] : files(p);
    return /\.test\.tsx?$/.test(n) && n !== SELF ? [p] : [];
  });
}

type Hit = { where: string; kind: "skip" | "fails"; ok: boolean };

function scan(): Hit[] {
  const hits: Hit[] = [];
  for (const f of files(ROOT)) {
    const lines = readFileSync(f, "utf8").split("\n");
    lines.forEach((line, i) => {
      const m = CALL.exec(line);
      if (!m || /^\s*\/\//.test(line)) return;
      const block: string[] = [];
      for (let j = i - 1; j >= 0 && /^\s*\/\//.test(lines[j]); j--) block.unshift(lines[j]);
      const trailing = line.includes("//") ? line.slice(line.lastIndexOf("//")) : "";
      const note = [...block, trailing].join(" ");
      const reason = note.slice(note.indexOf("skip-reason:"));
      const ok = note.includes("skip-reason:") && LEGACY.test(reason);
      hits.push({ where: `${relative(ROOT, f)}:${i + 1}`, kind: m[2] as Hit["kind"], ok });
    });
  }
  return hits;
}

const hits = scan();
const skips = hits.filter((h) => h.kind === "skip").length;
const fails = hits.length - skips;

describe(`skip inventory: ${skips} skipped, ${fails} expected-fail in tests/unit`, () => {
  it(`every skip/expected-fail (${hits.length}) has a skip-reason: comment naming its legacy file`, () => {
    expect(hits.filter((h) => !h.ok).map((h) => h.where)).toEqual([]);
  });

  it("the scan found the inventory (guards against a broken matcher)", () => {
    expect(hits.length).toBeGreaterThan(0);
  });
});
