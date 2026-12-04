// T-25 RUN A (LLMTELEMET-296): Kanban view page. Server shell loads the
// allowlisted kanban-data.json (missing file → the Python empty state, matching
// build_dashboard.py:74 embedding `{boards:[], collected_at}`).
import KanbanBoard from "@/components/t25/KanbanBoard";
import { loadKanbanData } from "@/lib/t25/load";
import type { KanbanData } from "@/lib/t25/types";
import "../../styles/kb.css";

export const dynamic = "force-dynamic";

export default async function KanbanPage() {
  // Missing file → empty payload (loader); stale schema_version throws loudly
  // like build_dashboard.py _load_versioned_opt.
  const data: KanbanData | null = await loadKanbanData();
  const boards = data?.boards ?? [];
  const sub = boards.length
    ? `${boards.length} boards · ${boards.reduce((n, b) => n + b.total, 0)} tasks`
    : "";
  return (
    <main className="view">
      <h1>
        Kanban
        <span className="muted normal-case tracking-normal ml-1" id="kanbansub">{sub}</span>
      </h1>
      <div id="kanbanview">
        <KanbanBoard data={data} />
      </div>
    </main>
  );
}
