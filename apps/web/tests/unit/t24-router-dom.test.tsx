// Legacy suite: tests/check_router_view.js (T-26 RUN D cross-check).
// T-24 B4: router parity fixture. Pins the derived numbers the Python page
// computes (routerview.js): the fleet scope (every profile renders — there is
// no per-profile router view to deep-link), chain/primary endpoint rows,
// credential slots, decision counters, and the mark resolution from endpoint
// provider keys.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

import RouterView from "@/components/router/RouterView";
import { ROUTER_SVG, rtAuthSpec, rtLogoSpec, rtPageGet } from "@/lib/router/derive";
import type { RouterData } from "@/lib/router/types";

const data: RouterData = {
  schema_version: 2,
  collected_at: Math.floor(Date.parse("2026-09-25T13:51:12Z") / 1000),
  vocab: { categories: ["code", "chat"], levels: ["high", "low"] },
  profiles: {
    work: {
      primary: { provider: "xai", prov: "xai", model: "grok-code-fast-1", url: "https://api.x.ai/v1", doc: "fast coding turns" },
      chain: [
        { provider: "anthropic", prov: "anthropic", model: "claude-sonnet-4", url: "https://api.anthropic.com" },
        { provider: "mystery-cloud", prov: "mystery-cloud", model: "mystery-model" },
      ],
      tasks: [{ provider: "opencode-go", prov: "opencode-go", model: "glm-5.3-flash", task: "lint" }],
      auth: {
        xai: { prov: "xai", type: "api key", creds: [{ label: "primary slot", source: "auth.json", last_status: "ok" }] },
        anthropic: { prov: "anthropic", type: "oauth" },
        "mystery-cloud": { prov: "mystery-cloud", type: "none" },
      },
      tier_router: {
        enabled: true,
        default_tier: "mid",
        tiers: [
          {
            name: "mid",
            doc: "default tier",
            mode: "pool",
            escalate_to: "big",
            why: [{ category: "code", level: "high" }],
            pool: [{ provider: "xai", prov: "xai", model: "grok-code-fast-1" }],
            fallback: [{ provider: "anthropic", prov: "anthropic", model: "claude-sonnet-4" }],
          },
        ],
      },
      decisions: {
        window_days: 7,
        total: 482,
        by_tier: { mid: 300, small: 180 },
        escalations: 4,
        defaulted: 9,
        failed_open: 1,
        budget_exhausted: 2,
        recent: [{ ts: 1_758_800_000, reason: "code", tier: "mid", used: "primary", model: "grok-code-fast-1", prov: "xai" }],
      },
    },
    personal: {
      primary: { provider: "gemini", prov: "gemini", model: "gemini-2.5-pro" },
      chain: [],
      tasks: [],
      auth: { gemini: { prov: "gemini", type: "api key" } },
    },
  },
};

describe("router scope + sub-pages", () => {
  it("the fleet is the scope: every profile renders on one page", () => {
    const html = renderToStaticMarkup(<RouterView data={data} />);
    expect(html).toContain('data-profile="work"');
    expect(html).toContain('data-profile="personal"');
    // Sub-page strip is there with the five legacy pages.
    expect(html).toContain("Providers");
    expect(html).toContain("Decisions");
  });

  it("?profile= scopes to one profile (routerview.js:366,385)", () => {
    const one = renderToStaticMarkup(<RouterView data={data} profile="work" />);
    expect(one).toContain('data-profile="work"');
    expect(one).not.toContain('data-profile="personal"');
    // an unknown pick falls back to the whole fleet
    const all = renderToStaticMarkup(<RouterView data={data} profile="nope" />);
    expect(all).toContain('data-profile="work"');
    expect(all).toContain('data-profile="personal"');
  });

  it("?page= selects the sub-page; unknown falls back to overview", () => {
    expect(rtPageGet("providers")).toBe("providers");
    expect(rtPageGet("nope")).toBe("overview");
    const providers = renderToStaticMarkup(<RouterView data={data} page="providers" />);
    expect(providers).toContain("API key");
    expect(providers).toContain("OAuth");
  });

  it("marks resolve from endpoint provider keys: xai path, unknown hexagon", () => {
    const html = renderToStaticMarkup(<RouterView data={data} />);
    // The chain hops carry the endpoint's prov key.
    expect(html).toContain(ROUTER_SVG.x);
    expect(html).toContain(ROUTER_SVG.anthropic);
    expect(html).toContain(ROUTER_SVG.googlegemini);
    // An unknown provider key resolves to the hexagon spec, never letters.
    expect(rtLogoSpec("mystery-cloud").hexagon).toBe(true);
    expect(rtLogoSpec("mystery-cloud").mono).toBe("");
    expect(html).not.toContain(">CL<");
    // Auth badge classes from the spec table.
    expect(rtAuthSpec("api key").cls).toBeTruthy();
    // rtLogoSpec normalises the payload's provider spellings.
    expect(rtLogoSpec("grok").svg).toBe("x");
    expect(rtLogoSpec("x-ai").svg).toBe("x");
  });

  it("decision counters render from the payload, never invented", () => {
    const dec = renderToStaticMarkup(<RouterView data={data} page="decisions" />);
    expect(dec).toContain("482");
    expect(dec).toContain("grok-code-fast-1");
  });
});
