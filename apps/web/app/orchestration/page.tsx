// T-25 RUN A (LLMTELEMET-296): Orchestration page — port of the legacy
// orchestration renderer (views.js:3539-3586). The graph is read from
// analytics-data.json's `orchestration` block (build_dashboard.py:70), the
// SAME artifact the Health/Detail pages read via the shared T-24 loader —
// no second artifact read here. A missing file or an empty block shows the
// legacy "No orchestration detected yet" line rather than an invented graph.
import "../../styles/orchestration-view.css";

import { loadAnalyticsData } from "@/lib/health/load";
import { ORCH_EMPTY, orchSub } from "@/lib/orchestration/derive";
import type { Orchestration } from "@/lib/orchestration/types";
import OrchestrationGraph from "@/components/orchestration/OrchestrationGraph";

export const dynamic = "force-dynamic";

export default async function OrchestrationPage() {
  const data = await loadAnalyticsData().catch(() => null);
  const orch: Orchestration | null = data?.orchestration ?? null;
  const hasEdges = Boolean(orch?.edges?.length);

  return (
    <main className="view" data-testid="orchestration-view">
      <h1>Orchestration</h1>
      <p className="muted" data-testid="orch-sub">
        {orch ? orchSub(orch) : "How brains, workers and agents hand work to each other."}
      </p>
      {hasEdges && orch ? (
        <OrchestrationGraph data={orch} />
      ) : (
        <section className="card orch-empty muted" data-testid="orch-empty">
          {ORCH_EMPTY}
        </section>
      )}
    </main>
  );
}
