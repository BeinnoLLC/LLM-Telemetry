// T-25 RUN A (LLMTELEMET-296): types for the Kanban view, mirroring
// collect_kanban.py's board_payload (views.js:3587-3590 comment).
export interface KanbanTask {
  id: string;
  title: string;
  assignee?: string | null;
  priority?: number | null;
  [key: string]: unknown;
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
  schema_version?: unknown;
  boards: KanbanBoard[];
  collected_at?: number;
}
