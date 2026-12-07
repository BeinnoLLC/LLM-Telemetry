// Legacy suite: tests/check_quota_view.js (T-26 RUN D cross-check).
// T-24 B4: quota parity fixture. Pins the derived numbers the Python page
// computes (quotaview.js): worst-first provider order, KPI counts, the
// freshness wording — and the B2 epoch regression: collected_at is epoch
// SECONDS, so "2m ago", never "20770d ago".
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

import QuotaView from "@/components/quota/QuotaView";
import { QvFleet, QvUncached } from "@/components/quota/quotaParts";
import { qvAcctExpiry, qvAcctLevel, qvAcctOrigin, qvCalls, qvLevel, qvPct, rtAgo } from "@/lib/quota/derive";
import type { QuotaData } from "@/lib/quota/types";

const NOW = Date.parse("2026-09-25T13:51:12Z") / 1000;

const data: QuotaData = {
  schema_version: 2,
  collected_at: NOW - 120,
  attention_percent: 90,
  profiles: {
    work: {
      cache_fetched_at: new Date((NOW - 60) * 1000).toISOString(),
      providers: {
        anthropic: {
          label: "Anthropic",
          plan: "Max 20x",
          api_calls_available: true,
          max_used_percent: 88,
          attention: false,
          windows: [
            { label: "5h", used_percent: 88, reset_at: "in 3h" },
            { label: "week", used_percent: 40, reset_at: null },
          ],
          accounts: [
            { label: "key-1", status: "ok", in_use: true, source: "file:~/.creds", expires_at_ms: (NOW + 3600) * 1000, request_count: 12 },
            { label: "key-2", status: "exhausted", failure_reason: "rate limited", last_error_code: 429 },
          ],
        },
        grok: {
          label: "Grok",
          plan: "SuperGrok",
          api_calls_available: true,
          max_used_percent: 95,
          attention: true,
          windows: [{ label: "5h", used_percent: 95, reset_at: "in 1h" }],
          accounts: [],
        },
        mystery: {
          label: "Mystery",
          plan: null,
          api_calls_available: null,
          max_used_percent: null,
          attention: false,
          unavailable_reason: "not logged in",
          windows: [],
          accounts: [],
        },
      },
    },
    personal: { providers: {} },
  },
};

describe("quota derivation (quotaview.js parity)", () => {
  it("collected_at is epoch seconds: '2m ago', not '20770d ago' (B2)", () => {
    vi.useFakeTimers({ now: NOW * 1000 });
    expect(rtAgo(data.collected_at)).toBe("2m ago");
    vi.useRealTimers();
  });

  it("levels and percentages follow the collector's own threshold", () => {
    expect(qvPct(88.005)).toBe(88.01);
    expect(qvLevel(88, 90)).toBe("warn");
    expect(qvLevel(95, 90)).toBe("bad");
    expect(qvLevel(null, 90)).toBe("mute");
    expect(qvLevel(30, null)).toBe("warn");
    expect(qvCalls(true)).toEqual({ t: "callable", cls: "ok" });
    expect(qvCalls(null)).toEqual({ t: "not reported", cls: "mute" });
  });

  it("account verdicts: level, origin in words, expiry as a duration", () => {
    const [key1, key2] = data.profiles!.work!.providers!.anthropic.accounts!;
    expect(qvAcctLevel(key1)).toBe("ok");
    expect(qvAcctLevel(key2)).toBe("warn");
    expect(qvAcctOrigin(key1)).toBe("auth file");
    vi.useFakeTimers({ now: NOW * 1000 });
    expect(qvAcctExpiry(key1.expires_at_ms)).toBe("expires in 1h");
    vi.useRealTimers();
  });
});

describe("quota SSR card", () => {
  const html = renderToStaticMarkup(<QuotaView data={data} page="headroom" />);

  it("orders providers worst first (grok, anthropic, mystery)", () => {
    const order = [...html.matchAll(/data-provider="([^"]+)"/g)].map((m) => m[1]);
    expect(order).toEqual(["grok", "anthropic", "mystery"]);
  });

  it("renders the attention line, windows and the near-limit badge", () => {
    expect(html).toContain("95% max");
    expect(html).toContain("88% max");
    expect(html).toContain("no reading");
    expect(html).toContain("1 near limit");
    expect(html).toContain("rate limited");
  });

  it("fleet strip counts the whole payload, uncached explainer collapses personal", () => {
    const fleet = renderToStaticMarkup(<QvFleet data={data} />);
    expect(fleet).toContain("3");
    expect(fleet).toContain("2/3");
    const unc = renderToStaticMarkup(<QvUncached data={data} />);
    expect(unc).toContain("personal");
    expect(unc).toContain("no-quota-cache");
  });
});
