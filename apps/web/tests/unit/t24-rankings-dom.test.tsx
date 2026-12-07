// Legacy suite: tests/check_rankings.js (T-26 RUN D cross-check).
// T-24 B4: rankings parity fixture. Same fixture the parity oracle would
// serve; the assertions pin the derived numbers the Python page computes
// (views.js renderRankings): window default (week), row order/shares/counts,
// the pinned Other tail, freshness label, and the sortable table contract.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

import RankingsTable from "@/components/rankings/RankingsTable";
import RankingsView from "@/components/rankings/RankingsView";
import { freshness, pickWindow, rowsOf, trendView } from "@/lib/rankings/derive";
import { sortRows } from "@/lib/table";
import type { RankingsData, RankingsWindow } from "@/lib/rankings/types";

const win = (over: Partial<RankingsWindow> = {}): RankingsWindow => ({
  days: 7,
  start: "2026-09-18",
  end: "2026-09-25",
  total: 1_000_000,
  top: [
    { rank: 1, model: "x-ai/grok-code-fast-1", tokens: 460_000, share: 46, trend: 1.2 },
    { rank: 2, model: "google/gemini-2.5-pro", tokens: 300_000, share: 30, trend: -0.8 },
    { rank: 3, model: "moonshotai/kimi-k2", tokens: 120_000, share: 12, trend: 0 },
  ],
  other: { tokens: 120_000, share: 12, models: 24 },
  ...over,
});

const data: RankingsData = {
  schema_version: 2,
  status: "ok",
  as_of: "2026-09-25T13:51:12Z",
  fetched_at: "2026-09-25T13:50:00Z",
  attribution: { url: "https://openrouter.ai/rankings" },
  views: { day: win({ days: 1, total: 120_000 }), week: win(), month: win({ days: 30 }) },
};

describe("rankings derivation (views.js parity)", () => {
  it("defaults to week; ?span= only wins when the payload carries it", () => {
    expect(pickWindow(data, undefined).id).toBe("week");
    expect(pickWindow(data, "month").id).toBe("month");
    // Unknown span falls back to week, not day (views.js:3532).
    expect(pickWindow(data, "quarter").id).toBe("week");
  });

  it("freshness is fresh under 48h, old past it, unknown without a stamp", () => {
    const ts = Date.parse(data.fetched_at || "");
    vi.useFakeTimers({ now: ts + 2 * 3600 * 1000 });
    expect(freshness(data).state).toBe("fresh");
    expect(freshness(data).label).toBe("2h ago");
    vi.useFakeTimers({ now: ts + 50 * 3600 * 1000 });
    expect(freshness(data).state).toBe("old");
    vi.useRealTimers();
    expect(freshness({ ...data, fetched_at: undefined }).state).toBe("unknown");
  });

  it("rows keep rank order, K/M shares, trend arrows, pinned Other", () => {
    const rows = rowsOf(data.views!.week!);
    expect(rows.map((r) => r.model)).toEqual(["grok-code-fast-1", "gemini-2.5-pro", "kimi-k2", "Other"]);
    expect(rows[0].tokens).toBe("460.0K");
    expect(rows[0].shareText).toBe("46.0%");
    expect(rows[0].trend!.text).toBe("↑ 1.2");
    expect(rows[1].trend!.tone).toBe("bad");
    expect(rows[2].trend!.text).toBe("—");
    expect(rows[3].other).toBe(true);
    expect(rows[3].otherModels).toBe(24);
    expect(trendView(null).title).toContain("no earlier usage");
  });

  it("table sort keeps Other pinned and empties last in both directions", () => {
    const rows = rowsOf(data.views!.week!);
    const text = (r: (typeof rows)[number], key: string) =>
      key === "Tokens" ? r.tokens : key === "Model" ? r.model : key === "#" ? r.rank : r.shareText;
    const asc = sortRows(rows, (r) => r.other, text, "Tokens", "asc", true);
    expect(asc[0].model).toBe("kimi-k2");
    expect(asc.at(-1)!.other).toBe(true);
    const desc = sortRows(rows, (r) => r.other, text, "Tokens", "desc", true);
    expect(desc[0].model).toBe("grok-code-fast-1");
    expect(desc.at(-1)!.other).toBe(true);
  });
});

describe("rankings SSR card", () => {
  const html = renderToStaticMarkup(<RankingsView data={data} />);

  it("renders the week board with seg buttons and attribution", () => {
    // The <h1>Rankings</h1> lives on the page, not in the card.
    expect(html).toContain('data-rk-window="week"');
    expect(html).toContain("460.0K");
    expect(html).toContain("https://openrouter.ai/rankings");
    expect(html).toContain("aria-checked");
  });

  it("error cards surface the payload reason (detail and last_error)", () => {
    const err = renderToStaticMarkup(
      <RankingsView
        data={{ schema_version: 2, status: "error", as_of: "2026-09-25T13:00:00Z", last_error: { reason: "collector failed", at: "2026-09-25T13:00:00Z", detail: "HTTP 401 from OpenRouter" } }}
      />,
    );
    expect(err).toContain("collector failed");
    expect(err).toContain("HTTP 401 from OpenRouter");
    expect(err).toContain("rankings.timer");
  });
});

describe("rankings SSR table", () => {
  it("renders the sortable header and pinned Other row", () => {
    const t = renderToStaticMarkup(<RankingsTable rows={rowsOf(data.views!.week!)} ntop={10} />);
    expect(t).toContain('aria-sort="none"');
    expect(t).toContain('data-pin="end"');
    expect(t).toContain("(24 more)");
  });
});
