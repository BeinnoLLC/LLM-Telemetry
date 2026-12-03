// T-24: Rankings view page. rankings-data.json is a collector artifact,
// so a wrong schema_version must fail loudly; a missing file keeps the
// legacy "nothing is shown rather than a guess" behaviour. The analytics
// payload is loaded too, because the marks need the billing evidence rows
// that buildModelProv consumes (main.js:783 buildModelProv(DATA.rows)) —
// model names alone cannot tell Gemini from OpenCode.
import RankingsView from "@/components/rankings/RankingsView";
import { loadAnalyticsData } from "@/lib/health/load";
import { loadRankingsData } from "@/lib/rankings/load";
import type { RankingsData } from "@/lib/rankings/types";
import { billingRows, buildModelProv } from "@/lib/home-board/rt-mark";
import { reportsDir } from "@/lib/live-feed/artifacts";
import "../../styles/rankings-view.css";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

function one(params: SearchParams, key: string): string {
  const value = params[key];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function RankingsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = await searchParams;
  let data: RankingsData | null = null;
  let analytics = null;
  try {
    data = await loadRankingsData();
  } catch {
    data = null;
  }
  try {
    analytics = await loadAnalyticsData(reportsDir());
  } catch {
    analytics = null;
  }
  const provmap = buildModelProv(billingRows(analytics));

  return (
    <main className="view" data-rankings-span={one(query, "span") || "week"}>
      <h1>Rankings</h1>
      {data ? (
        <RankingsView data={data} span={one(query, "span")} provmap={provmap} />
      ) : (
        <p className="empty-state">
          No rankings data embedded in this build.
        </p>
      )}
    </main>
  );
}
