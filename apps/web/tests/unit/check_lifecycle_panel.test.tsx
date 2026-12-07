// Legacy port: tests/check_lifecycle_panel.js (T-26 Run H, LLMTELEMET-297).
// #81/P9-04 session-lifecycle panel in Health — compression pressure only.
// Legacy assertions: 9 (+ crash guard). Ported: 7. Skipped: 2 (see below).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import HealthView from "@/components/health/HealthView";
import type { HealthProfile } from "@/lib/health/types";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
const fixture = JSON.parse(readFileSync(join(repoRoot, "examples/reports/analytics-data.json"), "utf8"));

function render(profile: HealthProfile, key = "work"): Document {
  const html = renderToStaticMarkup(<HealthView data={fixture} profileKey={key} profile={profile} project="" />);
  const doc = document.implementation.createHTMLDocument("t");
  doc.body.innerHTML = html;
  return doc;
}
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

describe("check_lifecycle_panel.js — Health lifecycle card", () => {
  // skip-reason: Next omits #lifecard instead of pre-rendering it hidden; tests/check_lifecycle_panel.js
  it.skip("the lifecycle card starts hidden (/id=\"lifecard\" hidden>/) — legacy toggled a pre-rendered hidden node; Next omits #lifecard from markup when there is no pressure, covered by the hide assertions below (tests/check_lifecycle_panel.js)", () => {});
  // skip-reason: legacy built-page function signature, no Next equivalent; tests/check_lifecycle_panel.js
  it.skip("renderLifecycle(pressure) signature — legacy built-page function, no Next equivalent; the card is derived from profile.compression_pressure via pressureRows() (tests/check_lifecycle_panel.js)", () => {});

  const work = render(fixture.profiles.work as HealthProfile);

  it("the lifecycle card is shown for a profile with real compression-pressure data", () => {
    expect(work.getElementById("lifecard")).not.toBeNull();
  });
  it("the lifecycle card no longer renders end_reason chips (moved to the Outcomes card)", () => {
    expect(work.querySelectorAll("#lifereasons span").length).toBe(0);
  });
  it("a compression-pressure session shows its title", () => {
    expect(work.getElementById("lifecard")!.textContent).toContain("Refactor the billing parser");
  });
  it("a compression_failure_error string renders verbatim", () => {
    expect(work.getElementById("lifecard")!.textContent).toContain("context window exceeded");
  });
  it("the lifecycle card is hidden entirely for a profile with no compression pressure", () => {
    expect(render(fixture.profiles.personal as HealthProfile, "personal").getElementById("lifecard")).toBeNull();
  });
  it("the card is shown as soon as a real compression-pressure session exists, and hides once pressure is empty again", () => {
    const p = clone(fixture.profiles.personal) as HealthProfile;
    p.compression_pressure = [{ id: "x", title: "t", fallback_streak: 1, ineffective_count: 0, error: "" }];
    expect(render(p, "personal").getElementById("lifecard")).not.toBeNull();
    p.compression_pressure = [];
    expect(render(p, "personal").getElementById("lifecard")).toBeNull();
  });
});
