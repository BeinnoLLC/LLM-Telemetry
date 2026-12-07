// T-25 RUN A (LLMTELEMET-296): DOM contract for the Kanban board. The fixture
// is a hand-written payload shaped exactly like collect_kanban.py:59-64
// board_payload() writes it (counts per status, columns in STATUS_ORDER, tasks
// with the descriptive fields only), so both the empty and the populated
// render paths are pinned.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import KanbanBoard from "../../components/t25/KanbanBoard";
import type { KanbanData } from "../../lib/t25/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const board: KanbanData = {
  schema_version: 3,
  collected_at: 1790000000,
  boards: [{
    name: "demo",
    total: 7,
    counts: { triage: 0, todo: 1, running: 2, blocked: 0, done: 3 },
    columns: [
      { status: "triage", count: 0, tasks: [] },
      {
        status: "todo", count: 1, tasks: [
          { id: "t-1", title: "First card", status: "todo", assignee: "hermes", priority: 1 },
        ],
      },
      {
        status: "running", count: 2, tasks: [
          { id: "t-2", title: "Second card", status: "running", assignee: "", priority: null },
          { id: "t-3", title: "Third card", status: "running", assignee: "pi", priority: 3 },
        ],
      },
      { status: "blocked", count: 0, tasks: [] },
      {
        status: "done", count: 3, tasks: [
          // collect_kanban trims done lanes to MAX_DONE; count > tasks.length
          // must render the `+N more` line.
          { id: "t-4", title: "Fourth card", status: "done", assignee: "hermes", priority: null },
        ],
      },
    ],
  }],
};

let host: HTMLDivElement;
let root: Root;

function mount(data: KanbanData | null): void {
  act(() => {
    root.render(createElement(KanbanBoard, { data }));
  });
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("KanbanBoard", () => {
  it("renders the verbatim empty card when there are no boards", () => {
    mount({ schema_version: 3, boards: [] });
    expect(host.textContent).toBe(
      "No kanban boards found — boards appear here once Hermes creates tasks under its kanban directory.",
    );
  });

  it("renders the board selector and swimlanes with cards", () => {
    mount(board);
    const select = host.querySelector<HTMLSelectElement>("select#kb-board.kb-select");
    expect(select).not.toBeNull();
    const options = [...select!.options].map((o) => ({ value: o.value, text: o.textContent }));
    expect(options).toEqual([{ value: "demo", text: "demo (7)" }]);
    expect(select!.value).toBe("demo");

    const lanes = [...host.querySelectorAll("section.kb-lane")];
    expect(lanes.map((l) => l.getAttribute("data-status")))
      .toEqual(["triage", "todo", "running", "blocked", "done"]);
    expect(lanes.map((l) => l.querySelector(".kb-count")?.textContent))
      .toEqual(["0", "1", "2", "0", "3"]);

    const todo = lanes[1];
    const card = todo.querySelector(".kb-card");
    expect(card?.getAttribute("title")).toBe("t-1");
    expect(card?.querySelector(".kb-title")?.textContent).toBe("First card");
    expect(card?.querySelector(".kb-meta")?.textContent).toBe("hermes · P1");
    // priority unset → no ` · P…` suffix; assignee fallback 'unassigned'.
    const runningCards = [...lanes[2].querySelectorAll(".kb-card .kb-meta")];
    expect(runningCards.map((m) => m.textContent)).toEqual(["unassigned", "pi · P3"]);
    // Empty placeholder lane.
    expect(lanes[3].querySelector(".kb-none")?.textContent).toBe("empty");
    expect(lanes[3].querySelectorAll(".kb-card")).toHaveLength(0);
    // `+N more` when the stored count exceeds the copied card list.
    expect(lanes[4].querySelector(".kb-more")?.textContent).toBe("+2 more");
    expect(lanes[0].querySelector(".kb-more")).toBeNull();
  });

  it("switches boards on selection and keeps the last pick in module state", () => {
    mount({ ...board, boards: [board.boards[0], { ...board.boards[0], name: "second", total: 0, counts: {}, columns: [] }] });
    const select = host.querySelector<HTMLSelectElement>("select#kb-board")!;
    act(() => {
      select.value = "second";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(host.querySelector<HTMLSelectElement>("select#kb-board")!.value).toBe("second");
    // Lanes re-render for the picked board (none in this fixture).
    expect(host.querySelectorAll("section.kb-lane")).toHaveLength(0);

    // A stale last-selection (board gone) resets to boards[0].
    act(() => {
      root.render(createElement(KanbanBoard, {
        data: { schema_version: 3, boards: [board.boards[0]] },
      }));
    });
    expect(host.querySelector<HTMLSelectElement>("select#kb-board")!.value).toBe("demo");
  });

  it("resets a stale module selection to boards[0] on a fresh mount", () => {
    const second = { ...board.boards[0], name: "second", total: 0, counts: {}, columns: [] };
    mount({ ...board, boards: [board.boards[0], second] });
    act(() => {
      const select = host.querySelector<HTMLSelectElement>("select#kb-board")!;
      select.value = "second";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    act(() => root.unmount());
    root = createRoot(host);
    // Module state still says "second", which no longer exists.
    mount({ schema_version: 3, boards: [{ ...board.boards[0], name: "other" }, board.boards[0]] });
    const select = host.querySelector<HTMLSelectElement>("select#kb-board")!;
    expect(select.value).toBe("other");
    expect(host.querySelectorAll("section.kb-lane")).toHaveLength(5);

    // The guard must also persist the reset: module selection is now "other",
    // so a later mount with boards [second, other] keeps "other". Without the
    // guard the module still holds the stale name and the DOM falls back to
    // the first option ("second").
    act(() => root.unmount());
    root = createRoot(host);
    mount({ schema_version: 3, boards: [second, { ...board.boards[0], name: "other" }] });
    expect(host.querySelector<HTMLSelectElement>("select#kb-board")!.value).toBe("other");
  });

  it("renders `+N more` only on lanes whose count exceeds their task list", () => {
    const b = board.boards[0];
    const columns = b.columns.map((c) =>
      c.status === "running" ? { ...c, count: 12 } : c.status === "done" ? { ...c, count: 1 } : c);
    mount({ schema_version: 3, boards: [{ ...b, columns }] });
    const more = [...host.querySelectorAll("section.kb-lane")].map(
      (l) => l.querySelector(".kb-more")?.textContent ?? null);
    expect(more).toEqual([null, null, "+10 more", null, null]);
  });
});
