// T-24: Health view page (views.js renderHealth + its seven sub-cards).
// analytics-data.json is a collector artifact, so a wrong schema_version is
// refused by the loader; a missing file keeps the legacy "nothing is shown
// rather than a guess" behaviour. Scope follows the legacy rules
// (router.js pvSyncCurrent + pvFilter): the merged fleet view is the default
// when two or more profiles are collected, a lone profile is its own view,
// and ?profile= deep-links one profile. The chip strip below the heading
// makes the current scope explicit either way. ?project= scopes which models
// appear (views.js:2407-2420) — rates stay global because errors.log has no
// project dimension.
import Link from "next/link";

import HealthView from "@/components/health/HealthView";
import { loadAnalyticsData } from "@/lib/health/load";
import { resolveScope } from "@/lib/health/merge";
import { billingRows, buildModelProv } from "@/lib/home-board/rt-mark";
import { reportsDir } from "@/lib/live-feed/artifacts";
import "../../styles/health-view.css";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

function one(params: SearchParams, key: string): string {
  const v = params[key];
  if (Array.isArray(v)) return v[0] || "";
  return v || "";
}

// The scope chip strip: merged fleet view + each profile as a deep link.
// The legacy page kept its scope visible through the profile chip strip
// (router.js pvChips); the SSR port carries the same affordance as links.
function ScopeChips({
  names,
  activeKey,
  merged,
  project,
}: {
  names: string[];
  activeKey: string;
  merged: boolean;
  project: string;
}) {
  if (names.length < 2) return null;
  const href = (profile?: string) => {
    const q = new URLSearchParams();
    if (profile) q.set("profile", profile);
    if (project) q.set("project", project);
    const s = q.toString();
    return s ? `./health?${s}` : "./health";
  };
  return (
    <nav className="hchips flex flex-wrap gap-1.5 items-center" aria-label="Profile scope">
      <Link
        className={`fchip${merged ? " on" : ""}`}
        href={href()}
        aria-current={merged ? "true" : undefined}
        title="Every profile merged (the legacy default view)"
      >
        All profiles ({names.length})
      </Link>
      {names.map((n) => (
        <Link
          key={n}
          className={`fchip${!merged && activeKey === n ? " on" : ""}`}
          href={href(n)}
          aria-current={!merged && activeKey === n ? "true" : undefined}
        >
          {n}
        </Link>
      ))}
    </nav>
  );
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
  const scope = resolveScope(data, profile);
  // views.js MODEL_PROV (views.js:783 buildModelProv): provider evidence
  // from the billing rows, so marks show the real brand, not a model-name
  // guess. The rows live at profiles[*].rows — there is no top-level array.
  const provmap = buildModelProv(billingRows(data));
  return (
    <main className="view" data-view="Health">
      <h1>Health</h1>
      <ScopeChips
        names={scope.names}
        activeKey={scope.key}
        merged={scope.merged}
        project={project}
      />
      {data ? (
        <HealthView
          data={data}
          profileKey={scope.key}
          profile={scope.profile || undefined}
          project={project}
          provmap={provmap}
        />
      ) : (
        <p className="empty-state">
          No analytics data embedded in this build.
        </p>
      )}
    </main>
  );
}
