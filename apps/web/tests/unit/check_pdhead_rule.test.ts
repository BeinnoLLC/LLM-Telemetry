// Legacy port: tests/check_pdhead_rule.js (T-26 Run H, LLMTELEMET-297, LLMTELEMET-311).
// Legacy assertions: 1. Ported: 1. Same regex, re-targeted from
// src/llm_telemetry/web/css/dashboard.css to the Next project drawer sheet.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../styles/project-drawer.css"), "utf8");
describe("check_pdhead_rule.js", () => {
  it(".pdhead rule exists and lays the header out with display:flex", () => {
    expect(css).toMatch(/\.pdhead\s*\{[^}]*display\s*:\s*flex/);
  });
});
