"use client";

// T-25 RUN A (LLMTELEMET-296): the Kanban board, a DOM-shaped port of
// views.js renderKanban (3590-3621). One board at a time via the #kb-board
// selector; the last-selected board lives in module state and resets to
// boards[0] when it goes stale (Python KANBAN_BOARD + the
// `boards.some(b => b.name === KANBAN_BOARD)` guard at views.js:3602).
// Every colour is a CSS token; no provider marks exist on this view (cards
// are tasks, not models).
import { useState } from "react";

import type { KanbanData } from "../../lib/t25/types";

// Module state, exactly like Python's `let KANBAN_BOARD = ''`.
let KANBAN_BOARD = "";

export default function KanbanBoard({ data }: { data: KanbanData | null }) {
  const boards = data?.boards ?? [];
  const [selected, setSelected] = useState(KANBAN_BOARD);

  if (!boards.length) {
    // Empty state, verbatim from views.js:3598.
    return (
      <div className="card kb-empty muted">
        No kanban boards found — boards appear here once Hermes creates tasks under its kanban directory.
      </div>
    );
  }

  // Stale last-selection resets to the first board (views.js:3602-3604).
  const current = boards.some((b) => b.name === selected) ? selected : boards[0].name;
  if (KANBAN_BOARD !== current) KANBAN_BOARD = current;
  const board = boards.find((b) => b.name === current) ?? boards[0];

  function pick(name: string): void {
    KANBAN_BOARD = name;
    setSelected(name);
  }

  return (
    <>
      <div className="kb-bar">
        <label className="muted" htmlFor="kb-board">Board</label>
        <select id="kb-board" className="kb-select" value={current}
          onChange={(e) => pick(e.target.value)}>
          {boards.map((b) => (
            <option key={b.name} value={b.name}>{`${b.name} (${b.total})`}</option>
          ))}
        </select>
      </div>
      <div className="kb-board">
        {board.columns.map((c) => {
          const cards = c.tasks.map((t) => (
            <div key={t.id} className="kb-card" title={t.id}>
              <div className="kb-title">{t.title}</div>
              {/* `assignee || 'unassigned'` and ` · P<n>` only when priority
                  is truthy (views.js:3616-3617). */}
              <div className="kb-meta muted">
                {t.assignee || "unassigned"}
                {t.priority ? ` · P${String(t.priority)}` : ""}
              </div>
            </div>
          ));
          // `+N more` whenever the stored count exceeds the copied card list
          // (collect_kanban trims done lanes, views.js:3618-3620).
          const more = c.count > c.tasks.length
            ? <div className="kb-more muted">{`+${c.count - c.tasks.length} more`}</div>
            : null;
          return (
            <section key={c.status} className="kb-lane" data-status={c.status}>
              <header className="kb-head">
                <span>{c.status}</span>
                <span className="kb-count">{c.count}</span>
              </header>
              <div className="kb-cards">
                {cards.length ? cards : <div className="kb-none muted">empty</div>}
                {more}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
