// T-25 RUN A (LLMTELEMET-296): DOM readers shared by the Python/Next Kanban
// parity spec. Identical readers run against both pages — only the url
// differs. innerText-style normalization everywhere; the strict comparison
// lives in the spec.
import type { Page } from "@playwright/test";

export async function kbDom(page: Page): Promise<{
  sub: string;
  body: string;
  empty: string | null;
  select: {
    value: string | null;
    options: Array<{ value: string; text: string }>;
  };
  lanes: Array<{
    status: string | null;
    head: string;
    count: string | null;
    cards: Array<{ title: string | null; titleText: string; meta: string }>;
    more: string | null;
    placeholder: string | null;
  }>;
}> {
  return page.evaluate(() => {
    const t = (el: Element | null | undefined): string =>
      (el?.textContent ?? "").replace(/\s+/g, " ").trim();
    const view = document.querySelector("#kanbanview");
    const select = view?.querySelector<HTMLSelectElement>("select#kb-board");
    return {
      sub: t(document.querySelector("#kanbansub")),
      body: t(view),
      empty: view?.querySelector(".kb-empty")?.textContent?.replace(/\s+/g, " ").trim() ?? null,
      select: {
        value: select?.value ?? null,
        options: select
          ? [...select.options].map((o) => ({ value: o.value, text: t(o) }))
          : [],
      },
      lanes: [...(view?.querySelectorAll("section.kb-lane") ?? [])].map((lane) => ({
        status: lane.getAttribute("data-status"),
        head: t(lane.querySelector(".kb-head")),
        count: lane.querySelector(".kb-count")?.textContent?.trim() ?? null,
        cards: [...lane.querySelectorAll(".kb-card")].map((card) => ({
          title: card.getAttribute("title"),
          titleText: t(card.querySelector(".kb-title")),
          meta: t(card.querySelector(".kb-meta")),
        })),
        more: t(lane.querySelector(".kb-more")) || null,
        placeholder: t(lane.querySelector(".kb-none")) || null,
      })),
    };
  });
}
