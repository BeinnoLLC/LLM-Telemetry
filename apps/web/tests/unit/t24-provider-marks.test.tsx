// B1 guard: every mark in the four page ports (Router, Rankings, Quota,
// Health) resolves through the legacy evidence chain — billing rows first
// (views.js MODEL_PROV), then the model-name shape (provOf) — and renders a
// real brand SVG or the neutral hexagon. A model-name guesser that falls
// back to a "CL"-style letter monogram is a hard-rule regression: letters
// are banned as ball/marks glyphs everywhere in this app.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

import { ProvMark, billingRows, buildModelProv, provMarkFor } from "@/lib/home-board/rt-mark";
import { DEFAULT_LOCAL_HOSTS, provOf } from "@/lib/usage-cost/usage";
import { ROUTER_SVG, rtLogoSpec } from "@/lib/router/derive";
import RankingsView from "@/components/rankings/RankingsView";
import QuotaView from "@/components/quota/QuotaView";
import HealthView from "@/components/health/HealthView";
import RouterView from "@/components/router/RouterView";
import { HEXAGON_PATH } from "@/lib/home-board/provider-icons";
import type { RankingsData } from "@/lib/rankings/types";
import type { AnalyticsData } from "@/lib/health/types";
import type { QuotaData } from "@/lib/quota/types";
import type { RouterData } from "@/lib/router/types";

describe("provOf resolves the real provider", () => {
  it("billing key wins verbatim, with the Grok aliases folded onto xai", () => {
    expect(provOf("gemini", "gemini-2.5-pro", "")).toBe("gemini");
    expect(provOf("opencode-go", "glm-5.3-flash", "")).toBe("opencode-go");
    expect(provOf("xai", "grok-code-fast-1", "")).toBe("xai");
    expect(provOf("x-ai", "grok-code-fast-1", "")).toBe("xai");
    expect(provOf("x.ai", "grok-code-fast-1", "")).toBe("xai");
    expect(provOf("grok", "grok-4", "")).toBe("xai");
  });

  it("base URL evidence beats the key when they disagree", () => {
    // api.x.ai/grok.com are Grok's own endpoints.
    expect(provOf("custom", "some-model", "https://api.x.ai/v1")).toBe("xai");
    expect(provOf("custom", "some-model", "https://grok.com/api")).toBe("xai");
    expect(provOf("custom", "some-model", "https://ollama.com")).toBe("ollama-cloud");
  });

  it("model-name shape catches grok/ and lan hosts", () => {
    expect(provOf("", "grok-4", "")).toBe("xai");
    expect(provOf("", "qwen3:8b", "http://10.0.0.5:11434")).toBe("local");
    expect(DEFAULT_LOCAL_HOSTS.some((h) => "10.0.0.5".startsWith(h))).toBe(true);
  });
});

describe("buildModelProv carries the billing evidence", () => {
  it("short model names map to the row's provider, first sighting wins", () => {
    const rows = [
      { model: "google/gemini-2.5-pro", provider: "gemini", base_url: "" },
      { model: "x-ai/grok-code-fast-1", provider: "x-ai", base_url: "https://api.x.ai/v1" },
      { model: "glm-5.3-flash", provider: "opencode-go", base_url: "" },
      { model: "qwen3:8b", provider: null, base_url: "http://10.0.0.5:11434" },
    ];
    const map = buildModelProv(rows);
    expect(map["gemini-2.5-pro"]).toBe("gemini");
    expect(map["grok-code-fast-1"]).toBe("xai");
    expect(map["glm-5.3-flash"]).toBe("opencode-go");
    expect(map["qwen3:8b"]).toBe("local");
  });

  it("billing evidence beats the model-name guess (A11 must-fix 1)", () => {
    // provOf("", "glm-4.7-flash:latest") guesses OpenCode Go from the name;
    // the row's own provider/base_url says the LAN Ollama.
    expect(provOf("", "glm-4.7-flash:latest", "")).toBe("opencode-go");
    const map = buildModelProv(
      billingRows({
        profiles: {
          work: {
            rows: [{ model: "glm-4.7-flash:latest", provider: "local", base_url: "http://10.0.0.5:11434" }],
          },
        },
      }),
    );
    expect(map["glm-4.7-flash:latest"]).toBe("local");
    expect(provMarkFor(map, "glm-4.7-flash:latest")).toBe("local");
  });

  it("billing rows come from profiles[*].rows — there is no top-level rows", () => {
    // A data blob with rows only at profiles[*].rows is the real shape.
    expect(billingRows(HL).map((r) => r.model)).toEqual(
      expect.arrayContaining(["google/gemini-2.5-pro", "x-ai/grok-4", "moonshotai/kimi-k2"]),
    );
    expect(billingRows({ profiles: {} })).toEqual([]);
    expect(billingRows(null)).toEqual([]);
  });

  it("provMarkFor: explicit key, then map, then the name shape", () => {
    const map = buildModelProv([{ model: "x-ai/grok-4", provider: "xai" }]);
    expect(provMarkFor(map, "x-ai/grok-4")).toBe("xai");
    expect(provMarkFor(map, "unknown-model", "ollama-cloud")).toBe("ollama-cloud");
    expect(provMarkFor(null, "claude-sonnet-4")).toBe("anthropic");
  });
});

describe("the mark itself is never a letter", () => {
  it("unknown providers get the hexagon spec, known ones keep brand paths", () => {
    const unk = rtLogoSpec("cloud-thing");
    expect(unk.mono).toBe("");
    expect(unk.hexagon).toBe(true);
    // xai ships the real X brand path in ROUTER_SVG.
    expect(rtLogoSpec("xai").svg).toBe("x");
    expect(ROUTER_SVG.x).toBeTruthy();
    expect(rtLogoSpec("gemini").svg).toBe("googlegemini");
    expect(ROUTER_SVG[rtLogoSpec("gemini").svg as string]).toBeTruthy();
    expect(ROUTER_SVG[rtLogoSpec("ollama-cloud").svg as string]).toBeTruthy();
    // The legacy router table keeps its mono tiles for the known no-svg trio.
    expect(rtLogoSpec("nous").mono).toBe("N");
  });

  it("ProvMark renders brand path or hexagon, never text glyphs", () => {
    const brand = renderToStaticMarkup(<ProvMark prov="xai" size={16} />);
    expect(brand).toContain(ROUTER_SVG.x);
    expect(brand).not.toContain("rt-mono");
    const unk = renderToStaticMarkup(<ProvMark prov="mystery-cloud" />);
    expect(unk).toContain(HEXAGON_PATH);
    expect(unk).not.toContain("rt-mono");
    expect(unk).not.toMatch(/>\s*[A-Z]{1,2}\s*</);
  });
});

// ---------------------------------------------------------------- fixtures
const RK: RankingsData = {
  schema_version: 2,
  status: "ok",
  as_of: "2026-09-25T13:00:00Z",
  views: {
    day: { days: 1, start: "", end: "", total: 100, top: [] },
    week: {
      days: 7,
      start: "2026-09-18",
      end: "2026-09-25",
      total: 1_000_000,
      top: [
        { rank: 1, model: "google/gemini-2.5-pro", tokens: 420_000, share: 42, trend: 1.5 },
        { rank: 2, model: "x-ai/grok-code-fast-1", tokens: 300_000, share: 30, trend: -2 },
        { rank: 3, model: "mystery/whatever-v9", tokens: 130_000, share: 13, trend: null },
      ],
      other: { tokens: 150_000, share: 15, models: 12 },
    },
    month: { days: 30, start: "", end: "", total: 100, top: [] },
  },
};

const HL: AnalyticsData = {
  generated: "2026-09-25T13:00:00Z",
  profiles: {
    work: {
      rows: [
        { model: "google/gemini-2.5-pro", provider: "gemini", base_url: "" },
        { model: "x-ai/grok-4", provider: "xai", base_url: "" },
        // The name guess for a glm model is OpenCode; the billing row says
        // this one is served by the LAN Ollama — evidence must win.
        { model: "glm-4.7-flash:latest", provider: "local", base_url: "http://10.0.0.5:11434" },
      ],
      health: [{ model: "gemini-2.5-pro", ok: 100, fail: 2, total: 102 }],
      failures_recent: [],
      compression_pressure: [],
      delegations: { children: 10, ok: 9, by_model: [{ model: "grok-4", rate: 90, n: 10, wasted_hours: 0.5 }], tools: [], recent: [] },
      tools: [],
      end_reasons: [{ reason: "completed", n: 50 }],
    },
    personal: {
      rows: [{ model: "moonshotai/kimi-k2", provider: "opencode-go", base_url: "" }],
      health: [{ model: "grok-4", ok: 40, fail: 10, total: 50 }],
      failures_recent: [],
      compression_pressure: [],
      delegations: { children: 10, ok: 5, by_model: [], tools: [], recent: [] },
      tools: [],
      end_reasons: [{ reason: "completed", n: 20 }],
    },
  },
};

const QT: QuotaData = {
  schema_version: 2,
  collected_at: Math.floor(Date.now() / 1000) - 120,
  attention_percent: 90,
  profiles: {
    work: {
      cache_fetched_at: new Date(Date.now() - 60_000).toISOString(),
      providers: {
        anthropic: {
          label: "Anthropic",
          plan: "Max 20x",
          api_calls_available: true,
          max_used_percent: 88,
          attention: false,
          windows: [{ label: "5h", used_percent: 88, reset_at: "3h" }],
          accounts: [],
        },
        grok: {
          label: "Grok",
          plan: "SuperGrok",
          api_calls_available: true,
          max_used_percent: 95,
          attention: true,
          windows: [{ label: "5h", used_percent: 95, reset_at: "1h" }],
          accounts: [],
        },
        mystery: {
          label: "Mystery",
          plan: null,
          api_calls_available: null,
          max_used_percent: null,
          attention: false,
          windows: [],
          accounts: [],
        },
      },
    },
    personal: { providers: {} },
  },
};

const RT: RouterData = {
  schema_version: 2,
  collected_at: Math.floor(Date.now() / 1000) - 120,
  vocab: {},
  profiles: {
    work: {
      primary: { provider: "xai", model: "grok-code-fast-1", url: "https://api.x.ai/v1" },
      chain: [{ provider: "mystery-cloud", model: "mystery-model" }],
      tasks: [],
      auth: {
        xai: { prov: "xai", type: "api key" },
        "mystery-cloud": { prov: "mystery-cloud", type: "none" },
      },
      decisions: {
        window_days: 7,
        total: 15,
        escalations: 0,
        defaulted: 0,
        failed_open: 0,
        budget_exhausted: 0,
        recent: [],
      },
    },
  },
};

// A11 hard rule: the four views must never emit a letter-monogram mark.
// rt-mono may appear only on the legacy router table's known no-svg trio
// (nous -> N, fireworks -> FW, moa -> hexagon glyph).
describe("the four views render brand marks, never letters", () => {
  const h = renderToStaticMarkup(
    <HealthView data={HL} profileKey="work" profile={HL.profiles?.work} project="" provmap={buildModelProv(billingRows(HL))} />,
  );
  const rk = renderToStaticMarkup(<RankingsView data={RK} provmap={{ "grok-code-fast-1": "xai", "gemini-2.5-pro": "gemini" }} />);
  const qt = renderToStaticMarkup(<QuotaView data={QT} page="headroom" />);
  const rt = renderToStaticMarkup(<RouterView data={RT} />);

  it("Rankings shows xai and gemini paths; unknown model gets the hexagon", () => {
    expect(rk).toContain(ROUTER_SVG.x);
    expect(rk).toContain(ROUTER_SVG.googlegemini);
    expect(rk).toContain(HEXAGON_PATH);
    expect(rk).not.toContain("rt-mono");
  });

  it("Health shows the billing evidence marks (gemini, xai)", () => {
    expect(h).toContain(ROUTER_SVG.googlegemini);
    expect(h).toContain(ROUTER_SVG.x);
    expect(h).not.toContain("rt-mono");
  });

  it("Quota shows per-provider marks; an unknown provider is a hexagon", () => {
    expect(qt).toContain(ROUTER_SVG.x);
    expect(qt).toContain(HEXAGON_PATH);
    expect(qt).not.toContain("rt-mono");
  });

  it("Router keeps legacy mono tiles only for the known trio", () => {
    // This fixture has no nous/fireworks providers, so no mono tile at all;
    // rtLogoSpec("nous").mono === "N" above pins the router-table parity.
    expect(rt).not.toContain("rt-mono");
    // Unknown providers never become "CL"-style tiles.
    expect(rt).not.toContain(">CL<");
  });
});
