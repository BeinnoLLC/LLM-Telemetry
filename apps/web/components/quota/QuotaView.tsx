// T-24: Quota view port — server component mirroring legacy quotaview.js
// renderQuotaView (490-526) markup class for class: fleet strip, sub-page
// strip, per-profile folding sections, uncached explainer. Fold/sub-page
// state lives in QuotaClient (same localStorage keys as the legacy); the
// server renders cards open, as the legacy does before localStorage applies.
import QuotaClient from "@/components/quota/QuotaClient";
import {
  esc,
  escA,
  QV_PAGES,
  qvFleet,
  qvSection,
  qvUncached,
  rtAgo,
} from "@/lib/quota/derive";
import type { QuotaData } from "@/lib/quota/types";

export default function QuotaView({
  data,
  page,
}: {
  data: QuotaData;
  page: string;
}) {
  const all = data.profiles || {};
  const names = Object.keys(all).sort();
  const attention = data.attention_percent ?? null;
  const strip = `<nav class="rt-pages" aria-label="Quota pages">${QV_PAGES.map(([id, label, tip]) => {
    const on = id === page;
    return `<button type="button" data-qvpage="${escA(id)}"${on ? ' aria-current="page"' : ""}` +
      ` title="${escA(tip)}" class="rt-page${on ? " rt-page-on" : ""}">${esc(label)}</button>`;
  }).join("")}</nav>`;
  // Sections only for profiles with figures; the plugin-uncached remainder
  // collapses into one explainer card so the strip does not repeat it N times.
  const drawn = names.filter((n) => Object.keys((all[n] || {}).providers || {}).length);
  const drawnHtml = drawn
    .map((n) => qvSection(n, all[n], page, data, new Set<string>()))
    .join("");
  const sub = data.collected_at
    ? `refreshed hourly · last ${rtAgo(data.collected_at / 1000)}`
    : "refreshed hourly";
  return (
    <div className="view-qv" data-qv-attention={attention ?? "unknown"}>
      <p className="muted qv-sub">{sub}</p>
      <div dangerouslySetInnerHTML={{ __html: qvFleet(data) + strip + drawnHtml + qvUncached(data) }} />
      <QuotaClient />
    </div>
  );
}
