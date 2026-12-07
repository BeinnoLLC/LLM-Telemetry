// Legacy port: tests/check_fleet_bar.js (T-26 Run C, LLMTELEMET-297).
// The legacy fleet bar (#tabs.fleetbar: kind filter .kseg, profile chip strip
// .fb-strip/.pchip, native <dialog> Manage picker, F hotkey, roving Tab stops)
// has NO Next.js counterpart yet: grep for fleetbar|fb-strip|kseg|pchip|fb-kinds
// over apps/web components/app/lib/styles is empty. What carries over is ported:
// the shared --kind-*/--fb-* tokens, "kind colour only from the token" for the
// Next sources, the LST-261 negative control, and the per-kind live counts
// (which Next shows as the Sessions-in-flight KPI chips).
// Legacy assertions: 92 chk() calls. Ported: 16 (the --fb-h:32px test is the token half of :95). Skipped: 76 in 14 named
// groups (each names its legacy lines) — the component does not exist.
// Environment note: legacy fails on this machine (also on main); the counts
// below come from the legacy source, not its failing output.
import { describe, expect, it } from "vitest";

import { EMPTY_THROUGHPUT, liveKpis, throughputFor } from "../../lib/home-board/kpis";
import type { JsonRecord, LiveProfile } from "../../lib/home-board/types";
import { read, tokensCss, webCodeFiles, webCssFiles } from "./legacy-scan/helpers";
import { fixtureLive } from "./legacy-live/mount";

const L = "tests/check_fleet_bar.js";
const tokens = tokensCss();

describe("check_fleet_bar.js — tokens are the single source of truth", () => {
  const KINDS = { hermes: "hsl(199 60% 56%)", pi: "hsl(265 55% 64%)", claude: "hsl(18 70% 60%)", codex: "hsl(152 50% 52%)" };
  for (const [k, v] of Object.entries(KINDS)) {
    it(`tokens.css declares --kind-${k}: ${v}`, () => expect(tokens.includes(`--kind-${k}:${v}`)).toBe(true));
  }
  for (const t of ["--fb-surface", "--fb-raise", "--fb-h", "--fb-r"]) {
    it(`tokens.css declares ${t}`, () => expect(new RegExp(t + ":").test(tokens)).toBe(true));
  }
  it("--fb-h is 32px (fleet bar 32 + 10)", () => expect(/--fb-h:32px/.test(tokens)).toBe(true));
  it("Next code carries no hsl() literal for a kind colour (PI 265, Claude 18, Codex 152, Hermes 199)", () => {
    const bad = webCodeFiles().filter((f) => !/tests\//.test(f) && /hsl\(\s*(265|18|152|199)\b/.test(read(f)));
    expect(bad).toEqual([]);
  });
  it("Next reads the kind colour from the --kind-* token", () => {
    expect(webCodeFiles().some((f) => /var\(--kind-(hermes|pi|claude|codex)\)/.test(read(f)))).toBe(true);
  });
  it("old .tabframe/.tabseg/.tabkind/.tabgrouplabel are gone from Next CSS", () => {
    expect(webCssFiles().filter((f) => /tabframe|tabseg|tabkind|tabgrouplabel/.test(read(f)))).toEqual([]);
  });
  it("negative control: the Running/model tile grid is gone from Home (LST-261)", () => {
    expect(webCodeFiles().filter((f) => !/tests\//.test(f) && /livetiles/.test(read(f)))).toEqual([]);
  });
});

describe("check_fleet_bar.js — per-kind live counts (Sessions-in-flight chips)", () => {
  const live = fixtureLive();
  const profiles = live.profiles as Record<string, LiveProfile>;
  const name = Object.keys(profiles)[0];
  const PI = ((live.pi_live as JsonRecord[]) ?? []).filter((r) => r.phase !== "idle");
  const AG: JsonRecord[] = [
    { engine: "claude", session_id: "c9", model: "anthropic/claude-opus-5", phase: "tool", idle_s: 1 },
    { engine: "claude", session_id: "c9", model: "anthropic/claude-opus-5", phase: "tool", idle_s: 2 },
  ];
  const chips = (pi: JsonRecord[], ag: JsonRecord[]) =>
    liveKpis(profiles[name], name, profiles, pi, ag, throughputFor(name, EMPTY_THROUGHPUT)).find((c) => c.key === "sessions")!.chips ?? [];
  const n = (cs: { text: string }[], k: string) => {
    const c = cs.find((x) => x.text.endsWith(` ${k}`));
    return c ? parseInt(c.text, 10) : 0;
  };
  it("PI count = pi_live (non-idle) length", () => expect(n(chips(PI, AG), "PI")).toBe(PI.length));
  it("Claude count de-duplicates by session id", () => expect(n(chips(PI, AG), "Claude")).toBe(1));
  it("Codex count is 0 with no sessions", () => expect(n(chips(PI, AG), "Codex")).toBe(0));
});

describe("check_fleet_bar.js — fleet bar component (absent in Next)", () => {
  const GAP = "GAP: no fleet bar component in apps/web";
  const skips: [string, string][] = [
    ["the PI agent pill uses var(--kind-pi) / color-mix (live.js ownerBadge)", "73-75"],
    ["<=1023px/<=639px collapse blocks, icon-only kinds, visually-hidden count, chip ellipsis (6)", "79-91"],
    ["Manage ::backdrop, indeterminate checkbox styled, bar height calc(var(--fb-h) + 10px) (3)", "92-95"],
    ["#tabs is the .fleetbar, .fb-strip role=toolbar, aria-pressed on kinds, All pressed (5)", "100-108"],
    ["kind counts on .kseg, data-empty dimming, empty kind still rendered (6)", "116-125"],
    ["pressing a kind flips aria-pressed without changing chips/profiles; profile off/on counts (8)", "131-147"],
    ["fixture Claude/Codex rows counted on the bar (1)", "152"],
    ["chip buttons, prefix span + aria-label, bot glyph, no name classification, live dot, off state, CSS states (12)", "158-175"],
    ["native <dialog> Manage picker, haspopup/expanded, open, pkon/pkhue/pklogo/pkgrp (6)", "179-187"],
    ["Escape/close/backdrop each close the dialog and return focus (9)", "190-209"],
    ["F hotkey: open, toggle, repeat ignored, filter box, Ctrl+F, other overlay (6)", "212-225"],
    ["roving Tab stops, arrows/Home/End/wrap, kind accessible names, focus kept across re-render (13)", "229-268"],
    ["hostile profile name is text in chip and dialog, no handler runs (4)", "273-281"],
    ["bot vs profile groups, group checkbox, search-filtered toggle, indeterminate, setSelectionRange, logo input (8)", "284-321"],
  ];
  // skip-reason: GAP: no fleet bar component in apps/web (legacy tests/check_fleet_bar.js)
  for (const [what, lines] of skips) it.skip(`${what} (${GAP}; legacy ${L}:${lines})`, () => {});
});
