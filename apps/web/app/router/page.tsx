// T-24: Router view page. Loads router-data.json server-side (no network, no
// collectors) and renders the ported Router view. The sub-page is a `?page=`
// param; the legacy dashboard's `?q=` filter is honoured so bookmarks keep
// working. Scope follows the legacy profile picker (routerview.js:366,385):
// every profile stacks by default and `?profile=<name>` scopes to one.
import RouterClient from "@/components/router/RouterClient";
import RouterView from "@/components/router/RouterView";
import { loadRouterData } from "@/lib/router/load";
import type { RouterData } from "@/lib/router/types";
import "../../styles/router-view.css";

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

function one(params: SearchParams, key: string): string {
  const value = params[key];
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function RouterPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const query = await searchParams;
  let data: RouterData | null = null;
  try {
    data = await loadRouterData();
  } catch {
    data = null;
  }

  return (
    <main className="view" data-router-page={one(query, "page") || "overview"}>
      <h1>Router</h1>
      {data ? (
        <>
          <RouterClient />
          <RouterView
            data={data}
            page={one(query, "page")}
            q={one(query, "q")}
            profile={one(query, "profile")}
          />
        </>
      ) : (
        <p className="empty-state">
          No router data — run <code>llm-telemetry router</code>.
        </p>
      )}
    </main>
  );
}
