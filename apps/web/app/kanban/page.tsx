// T-25 RUN A (LLMTELEMET-296): Kanban page — port of the legacy renderKanban
// (views.js:3587-3616). The boards come from kanban-data.json via the shared
// loader; a missing artifact shows the legacy "No kanban boards found" line.
import "../../styles/kanban-view.css";

import { loadKanbanData } from "@/lib/kanban/load";
import KanbanView from "@/components/kanban/KanbanView";

export const dynamic = "force-dynamic";

export default async function KanbanPage() {
  const data = await loadKanbanData().catch(() => null);

  return (
    <main className="view" data-testid="kanban-view">
      <h1>Kanban</h1>
      <p className="muted">Hermes task boards, one swimlane per status.</p>
      {data ? (
        <KanbanView boards={data.boards ?? []} />
      ) : (
        <div className="card kb-empty muted" data-testid="kanban-missing">
          No kanban boards found — boards appear here once Hermes creates tasks under its kanban directory.
        </div>
      )}
    </main>
  );
}
