// Legacy port: tests/check_agents_alive.js (T-26 Run H, LLMTELEMET-297).
// LST-258: the agents-alive panel was removed; the legacy suite only guards
// that #agentscard / #agentslist never come back. Legacy assertions: 2. Ported: 2
// (static scan over every apps/web app/component source, since the Next home
// board is assembled from many server components).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const web = join(dirname(fileURLToPath(import.meta.url)), "../..");
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|css)$/.test(n)) out.push(readFileSync(p, "utf8"));
  }
  return out;
}
const src = [...walk(join(web, "app")), ...walk(join(web, "components"))].join("\n");

describe("check_agents_alive.js — removed (LST-258)", () => {
  it("#agentscard removed (LST-258)", () => expect(src).not.toMatch(/agentscard/));
  it("#agentslist removed (LST-258)", () => expect(src).not.toMatch(/agentslist/));
});
