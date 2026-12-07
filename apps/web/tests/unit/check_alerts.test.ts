// T-26 RUN D — port of tests/check_alerts.js (#95/P10-07).
//
// The legacy suite read the dashboard.html Attention card (#alertscard,
// #alertslist, jump buttons). In the Next.js shell that card is gone: the
// header KPI "Active alerts" (lib/home-board/kpis.ts liveKpis) is the only
// alert surface, so the count / severity split / worst-rule assertions are
// ported against it and the row-list assertions are recorded as explicit
// skips. Numbers come from the shipped examples/reports/analytics-data.json.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  EMPTY_THROUGHPUT,
  liveKpis,
  throughputFor,
  type KpiStat,
} from "../../lib/home-board/kpis";
import type { AlertRow, AnalyticsProfile, LiveProfile } from "../../lib/home-board/types";

type FixtureProfile = LiveProfile & AnalyticsProfile;

const reports = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "../../../../examples/reports/analytics-data.json"),
    "utf8",
  ),
) as { profiles: Record<string, FixtureProfile> };

const cards = (profile: FixtureProfile | null): KpiStat[] =>
  liveKpis(profile, "work", profile ? { work: profile } : {}, [], [], throughputFor("work", EMPTY_THROUGHPUT, 0));

const alertCard = (profile: LiveProfile | null): KpiStat =>
  cards(profile).find((card) => card.key === "alerts")!;

describe("alerts — tests/check_alerts.js", () => {
  const work = reports.profiles.work;

  it("reflects every tripped alert in the profile (5)", () => {
    expect(work.alerts).toHaveLength(5);
    expect(alertCard(work).display).toBe("5");
  });

  it("splits severities and names the worst rule, not just a number", () => {
    const card = alertCard(work);
    expect(card.sub).toMatch(/critical/);
    expect(card.state).toBe("bad");
    const worst = [...(work.alerts ?? [])].sort(
      (a, b) => severityRank(b) - severityRank(a),
    )[0];
    expect(card.title).toBe(String(worst.why ?? worst.message ?? ""));
    expect(card.href).toBe("#/health");
  });

  it("keeps the real messages on the payload (delegation rate, orphan reaps)", () => {
    const text = JSON.stringify(work.alerts);
    expect(text).toContain("Delegation failure rate 31.2%");
    expect(text).toContain("orphaned in the last 24h");
  });

  it("uses the profile's own smaller count for the personal profile (1)", () => {
    const personal = reports.profiles.personal;
    expect(personal.alerts).toHaveLength(1);
    expect(alertCard(personal).display).toBe("1");
  });

  it("shows All clear when a profile has an empty alert list", () => {
    const card = alertCard({ live: [], alerts: [] } as unknown as LiveProfile);
    expect(card.display).toBe("0");
    expect(card.sub).toBe("All clear");
    expect(card.state).toBe("ok");
  });

  // The five-row Attention list with severity icons and a pickView() button per
  // row (#alertslist > div, #alertscount, onclick="pickView('Health')") has no
  // Next.js counterpart: the redesign replaced the card with the alerts KPI.
  // Re-adding the list is a product decision, so the assertions stay skipped.
  // skip-reason: no apps/web counterpart, see comment above (legacy tests/check_alerts.js)
  it.skip("renders five alert rows with severity icons (legacy tests/check_alerts.js)", () => {
    expect(work.alerts).toHaveLength(5);
  });

  // skip-reason: alert list card has no apps/web counterpart (product decision) (legacy tests/check_alerts.js)
  it.skip("offers a jump-to-Health button per alert (legacy tests/check_alerts.js)", () => {
    expect(alertCard(work).href).toBe("#/health");
  });

  // skip-reason: alert list card has no apps/web counterpart (product decision) (legacy tests/check_alerts.js)
  it.skip("hides the Attention card when no alert is tripped (legacy tests/check_alerts.js)", () => {
    expect(alertCard({ live: [], alerts: [] } as unknown as LiveProfile).display).toBe("0");
  });
});

function severityRank(alert: AlertRow): number {
  const rank: Record<string, number> = { info: 0, warning: 1, critical: 2 };
  return rank[String(alert.severity)] ?? 0;
}
