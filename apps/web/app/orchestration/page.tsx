// T-25 RUN A (LLMTELEMET-296): Orchestration view page. Server shell loads the
// analytics-data.json `orchestration` key (missing → the Python empty state,
// never an invented graph) and hands it to the client graph for the zoom.
import OrchestrationGraph from "@/components/t25/OrchestrationGraph";
import { loadOrchestration } from "@/lib/t25/load";
import "../../styles/orch.css";

export const dynamic = "force-dynamic";

export default async function OrchestrationPage() {
  // Missing artifact → the empty state; a corrupt/stale payload throws loudly
  // (the loader refuses it), never a silently wrong graph.
  const data = await loadOrchestration();
  const sub = data.edges.length
    ? `${data.edges.length} trigger paths · ${data.nodes.length} agents`
    : "";
  return (
    <main className="view">
      <h1>
        Orchestration
        <span className="muted normal-case tracking-normal ml-1" id="orchsub">{sub}</span>
      </h1>
      <div id="orchview">
        <OrchestrationGraph data={data} />
      </div>
    </main>
  );
}
