// T-24: Quota view port — server component mirroring legacy quotaview.js
// renderQuotaView (490-526) markup class for class: fleet strip, sub-page
// strip, per-profile folding sections, uncached explainer. Fold/sub-page
// state lives in QuotaClient (same localStorage keys as the legacy); the
// server renders cards open, as the legacy does before localStorage applies.
// Rendered as JSX components (quotaParts.tsx) instead of the legacy's
// innerHTML string builders. collected_at is epoch SECONDS (the collector
// writes seconds, matching every other artifact), so no /1000 here — a
// /1000 turns "2 minutes ago" into "20770 days ago".
import QuotaClient from "@/components/quota/QuotaClient";
import {
  QvFleet,
  QvSection,
  QvUncached,
} from "@/components/quota/quotaParts";
import { QV_PAGES, rtAgo } from "@/lib/quota/derive";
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
  // Sections only for profiles with figures; the plugin-uncached remainder
  // collapses into one explainer card so the strip does not repeat it N times.
  const drawn = names.filter((n) => Object.keys((all[n] || {}).providers || {}).length);
  const sub = data.collected_at
    ? `refreshed hourly · last ${rtAgo(data.collected_at)}`
    : "refreshed hourly";
  return (
    <div className="view-qv" data-qv-attention={attention ?? "unknown"}>
      <p className="muted qv-sub">{sub}</p>
      <QvFleet data={data} />
      <nav className="rt-pages" aria-label="Quota pages">
        {QV_PAGES.map(([id, label, tip]) => (
          <button
            key={id}
            type="button"
            data-qvpage={id}
            aria-current={id === page ? "page" : undefined}
            title={tip}
            className={`rt-page${id === page ? " rt-page-on" : ""}`}
          >
            {label}
          </button>
        ))}
      </nav>
      {drawn.map((n) => (
        <QvSection key={n} name={n} pdata={all[n]} page={page} data={data} folded={new Set<string>()} />
      ))}
      <QvUncached data={data} />
      <QuotaClient />
    </div>
  );
}
