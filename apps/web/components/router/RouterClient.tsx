// T-24: client wiring for the Router view. Ports the legacy routerview.js
// behaviours that need JS: open/fold persistence (localStorage, same keys as
// the legacy: `rt-open` and `rt-fold|<profile>|card`), expand/collapse-all on
// every profile row, and the compact-mode search filter with live count.
"use client";

import { useEffect } from "react";

const OPEN_KEY = "rt-open";
const FOLD_KEY = "rt-fold";

function readSet(key: string): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "[]");
    return v instanceof Array ? new Set(v.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function writeSet(key: string, s: Set<string>): void {
  try {
    localStorage.setItem(key, JSON.stringify([...s]));
  } catch {
    /* storage unavailable: defaults apply */
  }
}

export default function RouterClient() {
  useEffect(() => {
    const opened = readSet(OPEN_KEY);
    const folded = readSet(FOLD_KEY);

    // Restore per-card open state, then per-profile folds. Compact rows
    // (server-rendered collapsed) stay as the server left them.
    document.querySelectorAll<HTMLDetailsElement>("details[data-rtopen]").forEach((d) => {
      d.open = opened.has(d.dataset.rtopen as string);
    });
    document.querySelectorAll<HTMLDetailsElement>("details[data-rtfold]").forEach((d) => {
      if (d.classList.contains("rt-compact")) return;
      if (folded.has(d.dataset.rtfold as string)) d.open = false;
    });

    // Cards remember their open state; profile rows remember folds.
    const onToggle = (e: Event) => {
      const d = e.target as HTMLDetailsElement;
      if (!(d instanceof HTMLDetailsElement)) return;
      const key = d.dataset.rtopen ? OPEN_KEY : d.dataset.rtfold ? FOLD_KEY : null;
      if (!key) return;
      const id = d.dataset.rtopen || d.dataset.rtfold || "";
      const s = readSet(key);
      if (d.open) s.delete(id);
      else s.add(id);
      writeSet(key, s);
    };

    // Expand / collapse all cards within one profile row.
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as HTMLElement | null)?.closest?.("[data-rtall]") as HTMLElement | null;
      if (!btn) return;
      const prof = btn.closest("details[data-profile]") as HTMLDetailsElement | null;
      if (!prof) return;
      const open = btn.dataset.rtall === "open";
      prof.querySelectorAll<HTMLDetailsElement>("details[data-rtopen]").forEach((d) => {
        d.open = open;
      });
    };

    // Compact-mode filter: hide rows and cards that do not match.
    const find = document.querySelector<HTMLInputElement>("input.rt-find");
    const count = document.querySelector<HTMLElement>(".rt-count");
    let onInput: (() => void) | null = null;
    if (find) {
      const profiles = [...document.querySelectorAll<HTMLElement>("details[data-profile]")];
      const cards = [...document.querySelectorAll<HTMLElement>("details[data-rtopen]")];
      onInput = () => {
        const q = find.value.trim().toLowerCase();
        let shown = 0;
        profiles.forEach((p) => {
          const hit = !q || (p.dataset.profile as string).toLowerCase().includes(q);
          p.hidden = !hit;
          if (hit) shown++;
        });
        cards.forEach((c) => {
          const prof = c.closest("details[data-profile]") as HTMLElement | null;
          if (!prof) return;
          const ph = !q || (prof.dataset.profile as string).toLowerCase().includes(q);
          const hit =
            ph &&
            (!q ||
              (c.querySelector("summary")?.textContent || "").toLowerCase().includes(q) ||
              (c.querySelector(".rt-cbody")?.textContent || "").toLowerCase().includes(q));
          c.hidden = !hit;
        });
        if (count)
          count.textContent = q
            ? `${shown} of ${profiles.length} profiles`
            : `${profiles.length} profiles`;
      };
      find.addEventListener("input", onInput);
    }

    document.addEventListener("toggle", onToggle, true);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("toggle", onToggle, true);
      document.removeEventListener("click", onClick);
      if (onInput && find) find.removeEventListener("input", onInput);
    };
  }, []);

  return null;
}
