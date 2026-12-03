// T-24: Health view page (views.js renderHealth + its seven sub-cards).
// analytics-data.json is a collector artifact, so a wrong schema_version is
// refused by the loader; a missing file keeps the legacy "nothing is shown
// rather than a guess" behaviour. ?profile= selects the profile payload;
// ?project= scopes which models appear (views.js:2407-2420) — rates stay
// global because errors.log has no project dimension.
import HealthView from "@/components/health/HealthView";
import { loadAnalyticsData } from "@/lib/health/load";
import { resolveProfile } from "@/lib/health/derive";
import { reportsDir } from "@/lib/live-feed/artifacts";
import "../../styles/health-view.css";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

function one(params: SearchParams, key: string): string {
  const v = params[key];
  if (Array.isArray(v)) return v[0] || "";
  return v || "";
}

export default async function HealthPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const profile = one(params, "profile");
  const project = one(params, "project");
  let data = null;
  try {
    data = await loadAnalyticsData(reportsDir());
  } catch {
    data = null;
  }
  const { key, profile: prof } = resolveProfile(data, profile);
  return (
    <main className="view" data-view="Health">
      <h1>Health</h1>
      {data ? (
        <HealthView data={data} profileKey={key} profile={prof} project={project} />
      ) : (
        <p className="empty-state">
          No analytics data embedded in this build.
        </p>
      )}
    </main>
  );
}
