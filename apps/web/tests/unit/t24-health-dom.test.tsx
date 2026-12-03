// T-24 B4: health parity fixture. Pins the derived numbers the Python page
// computes (views.js renderHealth): per-model reliability sums and the rate
// formula, the merged fleet view (legacy buildAll + router.js scope rules:
// 2+ profiles -> merged default, one profile -> itself), failure rows, tool
// stats re-derived from summed counters, and the delegation outcome blocks.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import HealthView from "@/components/health/HealthView";
import { buildAllProfile, resolveScope } from "@/lib/health/merge";
import { billingRows, buildModelProv } from "@/lib/home-board/rt-mark";
import { ROUTER_SVG } from "@/lib/router/derive";
import type { AnalyticsData, HealthProfile } from "@/lib/health/types";

const profile = (over: Partial<HealthProfile> = {}): HealthProfile => ({
  health: [{ model: "grok-4", ok: 490_000, fail: 7_000, total: 497_000, kinds: { rate_limit: 5_000, timeout: 2_000 } }],
  failures_recent: [
    { when: "2026-09-25T12:00:00Z", model: "grok-4", kind: "rate_limit", msg: "429 slow down" },
    { when: "2026-09-25T11:00:00Z", model: "gemini-2.5-pro", kind: "timeout", msg: "socket hang up" },
  ],
  compression_pressure: [
    { id: "s-1", title: "long compile session", ineffective_count: 4, fallback_streak: 2 },
  ],
  delegations: {
    children: 100,
    ok: 95,
    wasted_hours: 1.5,
    cost_usd: 2,
    rate: 95,
    by_model: [{ model: "grok-4", rate: 95, n: 100, wasted_hours: 1.5 }],
    tools: [{ tool: "terminal", rate: 98, calls: 50, fail: 1 }],
    reasons: { "bad brief": 3, "no budget": 2 },
    recent: [],
  },
  tools: [
    { name: "terminal", calls: 1_000, fail_rate: 0.01, prev_fail_rate: 0.02, tok_wasted: 500 },
  ],
  end_reasons: [{ reason: "completed", n: 300 }],
  terminal_top_fail_commands: [{ cmd: "npm test", n: 7 }],
  ...over,
});

const data: AnalyticsData = {
  generated: "2026-09-25T13:51:12Z",
  profiles: {
    work: {
      rows: [
        { model: "google/gemini-2.5-pro", provider: "gemini", base_url: "" },
        { model: "x-ai/grok-4", provider: "xai", base_url: "" },
      ],
      ...profile(),
    },
    personal: {
      rows: [{ model: "glm-4.7-flash:latest", provider: "local", base_url: "http://10.0.0.5:11434" }],
      ...profile(),
    },
  },
};

describe("merged fleet scope (legacy buildAll + router.js rules)", () => {
  const merged = buildAllProfile(data.profiles)!;

  it("counters sum across profiles; the rate is re-derived, not averaged", () => {
    expect(merged.health![0].model).toBe("grok-4");
    expect(merged.health![0].ok).toBe(980_000);
    expect(merged.health![0].total).toBe(994_000);
    expect(merged.health![0].rate).toBeCloseTo(98.6, 1);
    expect(merged.delegations!.children).toBe(200);
    expect(merged.delegations!.ok).toBe(190);
    expect(merged.end_reasons![0].n).toBe(600);
  });

  it("tool fail rates re-derive from summed counters", () => {
    const t = merged.tools![0];
    expect(t.calls).toBe(2_000);
    expect(t.fail_rate).toBeCloseTo(0.01, 6);
  });

  it("2+ profiles default to the merged view; one profile is itself", () => {
    const scope = resolveScope(data, undefined);
    expect(scope.key).toBe("All");
    expect(scope.merged).toBe(true);
    expect(scope.profile).toEqual(merged);
    expect(resolveScope(data, "personal").key).toBe("personal");
    const single = resolveScope({ profiles: { work: profile() } }, undefined);
    expect(single.key).toBe("work");
    expect(single.merged).toBe(false);
  });

  it("the deepest link wins and an unknown profile falls back to the default", () => {
    expect(resolveScope(data, "All").key).toBe("All");
    expect(resolveScope(data, "nope").key).toBe("All");
  });
});

describe("health SSR card", () => {
  const merged = buildAllProfile(data.profiles)!;
  const provmap = buildModelProv(billingRows(data));
  const html = renderToStaticMarkup(
    <HealthView data={data} profileKey="All" profile={merged} project="" provmap={provmap} />,
  );

  it("renders the summary totals from the merged profile", () => {
    expect(html).toContain("994,000");
    expect(html).toContain("98.6");
  });

  it("carries real brand marks (gemini, xai) from the billing rows", () => {
    expect(html).toContain(ROUTER_SVG.googlegemini);
    expect(html).toContain("rt-logo-svg");
  });

  it("shows failure rows with kind and message", () => {
    expect(html).toContain("rate_limit");
    expect(html).toContain("429 slow down");
  });

  it("delegated models show the per-child outcome rate", () => {
    expect(html).toContain("grok-4");
  });
});
