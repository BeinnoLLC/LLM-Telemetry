"use client";
// T-25 RUN A (LLMTELEMET-296): client view for the Kanban tab, ported from
// the legacy renderer (views.js:3587-3616): one board at a time via a
// <select>, one swimlane per status column, cards with title + assignee +
// priority, a "+N more" line when the collector truncated the tasks, and the
// legacy no-boards empty line.
import { useMemo, useState } from "react";

import type { KanbanBoard } from "@/lib/kanban/types";

export function kanbanSub(boards: KanbanBoard[]): string {
  return boards.length
    ? `${boards.length} boards · ${boards.reduce((n, b) => n + b.total, 0)} tasks`
    : "";
}

export default function KanbanView({ boards }: { boards: KanbanBoard[] }) {
  const [name, setName] = useState(() => boards[0]?.name ?? "");
  const board = useMemo(
    () => boards.find((b) => b.name === name) ?? boards[0] ?? null,
    [boards, name],
  );

  if (!boards.length) {
    return (
      <div className="card kb-empty muted" data-testid="kanban-empty">
        No kanban boards found — boards appear here once Hermes creates tasks under its kanban directory.
      </div>
    );
  }
  if (!board) return null;

  return (
    <>
      <div className="kanbansub muted" data-testid="kanban-sub">
        {kanbanSub(boards)}
      </div>
      <div className="kb-bar">
        <label className="muted" htmlFor="kb-board">
          Board
        </label>
        <select
          id="kb-board"
          className="kb-select"
          value={board.name}
          onChange={(e) => setName(e.target.value)}
        >
          {boards.map((b) => (
            <option key={b.name} value={b.name}>
              {b.name} ({b.total})
            </option>
          ))}
        </select>
      </div>
      <div className="kb-board">
        {board.columns.map((c) => (
          <section key={c.status} className="kb-lane" data-status={c.status} data-testid="kanban-lane">
            <header className="kb-head">
              <span>{c.status}</span>
              <span className="kb-count">{c.count}</span>
            </header>
            <div className="kb-cards">
              {c.tasks.length === 0 && <div className="kb-none muted">empty</div>}
              {c.tasks.map((t) => (
                <div key={t.id} className="kb-card" title={t.id} data-testid="kanban-card">
                  <div className="kb-title">{t.title}</div>
                  <div className="kb-meta muted">
                    {t.assignee || "unassigned"}
                    {t.priority ? ` · P${String(t.priority)}` : ""}
                  </div>
                </div>
              ))}
              {c.count > c.tasks.length && (
                <div className="kb-more muted">+{c.count - c.tasks.length} more</div>
              )}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
