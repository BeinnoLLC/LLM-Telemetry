// T-24: Quota view page (quotaview.js renderQuotaView). quota-data.json is a
// collector artifact, so a wrong schema_version must fail loudly; a missing
// file keeps the legacy "nothing is shown rather than a guess" behaviour.
// The sub-page (?page=) is server-rendered so links and reloads keep it.
export const dynamic = "force-dynamic";

import QuotaView from "@/components/quota/QuotaView";
import { QV_PAGES } from "@/lib/quota/derive";
import { loadQuotaData } from "@/lib/quota/load";
import { reportsDir } from "@/lib/live-feed/artifacts";

type SearchParams = Record<string, string | string[] | undefined>;

function one(params: SearchParams, key: string): string {
  const v = params[key];
  if (Array.isArray(v)) return v[0] || "";
  return v || "";
}

export default async function QuotaPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const q = one(params, "page");
  const page = QV_PAGES.some(([id]) => id === q) ? q : "headroom";
  let data = null;
  try {
    data = await loadQuotaData(reportsDir());
  } catch {
    data = null;
  }
  return (
    <main className="view" data-quota-page={page}>
      <h1>Quota</h1>
      {data ? (
        <QuotaView data={data} page={page} />
      ) : (
        <p className="empty-state">No quota data embedded in this build.</p>
      )}
    </main>
  );
}
