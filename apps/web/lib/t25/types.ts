// T-25 RUN A (LLMTELEMET-296): shapes for the Orchestration and Kanban
// payloads, mirroring the Python page contracts exactly.
//
// - Orchestration: analytics-data.json `orchestration` key (collect_analytics.py
//   build_orchestration, embedded by build_dashboard.py:70 as
//   `{nodes:[],edges:[]}` when absent). The fixed `last` epoch 1790000000 in the
//   sample fixture is unused by the renderer — do not "fix" or time-window it.
// - Kanban: kanban-data.json (collect_kanban.py:59-64 board_payload) — one board
//   per Hermes kanban directory; columns follow STATUS_ORDER
//   (triage/todo/ready/running/blocked/review/done), unknown statuses appended.

export interface OrchNode {
  id: string;
  name: string;
  kind: string;
}

export interface OrchEdge {
  from: string;
  to: string;
  type: string;
  count: number;
  /** Unused by the renderer (views.js:3539-3585); kept for shape fidelity. */
  last?: number;
}

export interface OrchestrationData {
  nodes: OrchNode[];
  edges: OrchEdge[];
}

export interface KanbanTask {
  id: string;
  title: string;
  status: string;
  assignee?: string | null;
  priority?: number | null;
}

export interface KanbanColumn {
  status: string;
  count: number;
  tasks: KanbanTask[];
}

export interface KanbanBoard {
  name: string;
  total: number;
  counts: Record<string, number>;
  columns: KanbanColumn[];
}

export interface KanbanData {
  /** schema.py SCHEMA_VERSION (== 3), stamped by collect_kanban stamp(). */
  schema_version: number;
  boards: KanbanBoard[];
  collected_at?: number | null;
}
