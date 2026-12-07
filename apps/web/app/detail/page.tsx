// T-25 RUN A: Detail view page (views.js renderDetail region 700-770). One
// analytics-data.json read via the shared T-24 loader; missing file or wrong
// schema_version keeps the legacy "nothing is shown rather than a guess"
// behaviour (empty state, no invented rows). Scope follows the legacy rules
// (main.js buildAll + router.js pvFilter): two or more profiles default to
// the merged view — ledger rows concatenate with a profile tag and the
// heatmap merges on (day, provider, url, model) — while sessions_tree and
// context render per-profile only, so ?profile= deep-links them and the
// merged view shows their explicit empty states. Cross-filters mirror
// views.js:610-626 (date range, project, provider, model) and apply to the
// ledger rows only, exactly like the Python page.
import Link from "next/link";

import ContextCards from "@/components/detail/ContextCards";
import Heatmap from "@/components/detail/Heatmap";
import ModelTable from "@/components/detail/ModelTable";
import SessionsTree from "@/components/detail/SessionsTree";
import {
  deriveContext,
  deriveHeatmap,
  deriveModelTable,
  filterRows,
  heatSub,
} from "@/lib/detail/derive";
import { profileContext, profileHeatmap, profileTree } from "@/lib/detail/load";
import { resolveScope } from "@/lib/health/merge";
import { loadAnalyticsData } from "@/lib/health/load";
import { reportsDir } from "@/lib/live-feed/artifacts";
import type { AnalyticsData, HealthProfile } from "@/lib/health/types";
import type { AnalyticsRow, UsageFilters } from "@/lib/usage-cost/types";
import "../../styles/detail-view.css";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

function one(params: SearchParams, key: string): string {
  const v = params[key];
  if (Array.isArray(v)) return v[0] || "";
  return v || "";
}

/** main.js HM merge (61-64): same (d,p,url,m) key, per-profile sum. */
function mergedHeatCells(data: AnalyticsData | null) {
  const acc = new Map<
    string,
    { d: string; p: string; url: string; m: string; v: number }
  >();
  for (const [name, profile] of Object.entries(data?.profiles ?? {})) {
    if (!profile || name === "All") continue;
    for (const cell of profileHeatmap(profile)) {
      const p = String(cell.p ?? "");
      const url = String(cell.url ?? "");
      const m = String(cell.m ?? "");
      const k = `${cell.d}\u0000${p}\u0000${url}\u0000${m}`;
      const o = acc.get(k);
      if (o) o.v += +(cell.v ?? 0) || 0;
      else acc.set(k, { d: String(cell.d), p, url, m, v: +(cell.v ?? 0) || 0 });
    }
  }
  return [...acc.values()];
}

function profileRows(profile: HealthProfile | undefined, tag: string): AnalyticsRow[] {
  return (((profile as unknown as { rows?: AnalyticsRow[] }).rows ?? []) as AnalyticsRow[]).map(
    (r) => ({ ...r, profile: tag }),
  );
}

/** The legacy profile chip strip (router.js pvChips) as deep links. */
function ScopeChips({
  names,
  activeKey,
  merged,
  filters,
}: {
  names: string[];
  activeKey: string;
  merged: boolean;
  filters: UsageFilters;
}) {
  if (names.length < 2) return null;
  const href = (profile?: string) => {
    const q = new URLSearchParams();
    if (profile) q.set("profile", profile);
    if (filters.from) q.set("from", filters.from);
    if (filters.to) q.set("to", filters.to);
    if (filters.project) q.set("project", filters.project);
    if (filters.provider) q.set("provider", filters.provider);
    if (filters.model) q.set("model", filters.model);
    const s = q.toString();
    return s ? `./detail?${s}` : "./detail";
  };
  return (
    <nav className="hchips" aria-label="Profile scope">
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

export default async function DetailPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const profileParam = one(params, "profile");
  const filters: UsageFilters = {
    from: one(params, "from"),
    to: one(params, "to"),
    project: one(params, "project"),
    provider: one(params, "provider"),
    model: one(params, "model"),
  };
  let data: AnalyticsData | null = null;
  try {
    data = await loadAnalyticsData(reportsDir());
  } catch {
    data = null; // legacy: refuse to guess when the artifact is absent/stale
  }
  const scope = resolveScope(data, profileParam);
  const profiles = data?.profiles ?? {};

  // Ledger rows follow the scope: merged = every profile tagged, single =
  // that profile's rows only (main.js rows concat vs p.rows).
  const rows: AnalyticsRow[] = data
    ? scope.merged
      ? scope.names.flatMap((name) => profileRows(profiles[name], name))
      : profileRows(profiles[scope.key], scope.key)
    : [];
  const filtered = filterRows(rows, filters);

  const heatCells = data
    ? scope.merged
      ? mergedHeatCells(data)
      : profileHeatmap(profiles[scope.key])
    : [];
  const heat = deriveHeatmap(heatCells, new Date());

  const tree = !data || scope.merged ? [] : profileTree(profiles[scope.key]);
  const ctx = !data || scope.merged ? null : profileContext(profiles[scope.key]);

  return (
    <main
      className="view"
      data-view="Detail"
      data-detail-scope={scope.key}
      data-detail-merged={scope.merged ? "1" : ""}
      data-detail-source={data ? "artifact" : "n/a"}
    >
      <h1>Detail</h1>
      <ScopeChips names={scope.names} activeKey={scope.key} merged={scope.merged} filters={filters} />
      {!data ? (
        <p className="empty-state">No analytics data embedded in this build.</p>
      ) : (
        <>
          <section className="card detail-card" id="cardHeatmap">
            <h2>Activity heatmap</h2>
            <Heatmap model={heat} />
            <p className="muted heatsub" data-active-days={heat.activeDays}>
              {heatSub(heat)}
            </p>
          </section>
          <section className="card detail-card" id="cardModelTable">
            <h2>Per-model</h2>
            <ModelTable
              rows={deriveModelTable(filtered)}
              from={filters.from ?? ""}
              to={filters.to ?? ""}
            />
          </section>
          <section className="card detail-card" id="cardSesstree">
            <h2>Sessions → Tree</h2>
            <SessionsTree roots={tree} profile={scope.merged ? "" : scope.key} />
          </section>
          <section className="card detail-card" id="cardContext">
            <h2>Context &amp; compaction</h2>
            {ctx ? (
              <ContextCards ctx={deriveContext(ctx)} />
            ) : (
              <p className="muted">No session context data in range.</p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
