#!/usr/bin/env node
/**
 * Write apps/web/.buildstamp.json with the build-time lastUpdated value.
 * Run as a prebuild step so /api/health can expose when this build was made.
 * The value is the current UTC time in ISO-8601 (build time), which satisfies
 * the "last build or commit, injected at build time" requirement.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const out = path.join(ROOT, "apps/web/.buildstamp.json");
const buildEnv = process.env.BUILD_NUMBER || process.env.GITHUB_RUN_NUMBER || "";
const build = Number.parseInt(buildEnv, 10);
const stamp = {
  lastUpdated: new Date().toISOString(),
  ...(Number.isInteger(build) && build > 0 ? { build } : {}),
};
fs.writeFileSync(out, JSON.stringify(stamp, null, 2) + "\n");
console.log(`buildstamp: ${stamp.lastUpdated} -> ${path.relative(ROOT, out)}`);
