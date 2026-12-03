// LLMTELEMET-243 (T-24): Rankings view page. rankings-data.json is a
// collector artifact, so a wrong schema_version must fail loudly; a missing
// file keeps the legacy "nothing is shown rather than a guess" behaviour.
import RankingsView from "@/components/rankings/RankingsView";
import { loadRankingsData } from "@/lib/rankings/load";
import type { RankingsData } from "@/lib/rankings/types";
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
  try {
    data = await loadRankingsData();
  } catch {
    data = null;
  }

  return (
    <main className="view" data-rankings-span={one(query, "span") || "week"}>
      <h1>Rankings</h1>
      {data ? (
        <RankingsView data={data} span={one(query, "span")} />
      ) : (
        <p className="empty-state">
          No rankings data embedded in this build.
        </p>
      )}
    </main>
  );
}
