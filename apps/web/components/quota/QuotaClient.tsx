// T-24: client wiring for the Quota view. Ports the legacy quotaview.js
// behaviours that need JS: fold persistence (localStorage, same key as the
// legacy: `hermes-dash-quota-folded`, keys "<profile>|<card>" and
// "<profile>|*"), expand/collapse-all inside each profile row, and the
// sub-page strip (same stored key `hermes-dash-quota-page`; a click also
// pushes the URL so the server render honours it).
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { QV_PAGES } from "@/lib/quota/derive";

const FOLD_KEY = "hermes-dash-quota-folded";
const PAGE_KEY = "hermes-dash-quota-page";

function readSet(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(FOLD_KEY) || "[]");
    return v instanceof Array ? new Set(v.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function writeSet(s: Set<string>): void {
  try {
    localStorage.setItem(FOLD_KEY, JSON.stringify([...s]));
  } catch {
    /* storage unavailable: defaults apply */
  }
}

export default function QuotaClient() {
  const router = useRouter();
  useEffect(() => {
    const folded = readSet();

    // Restore per-card and per-profile folds; cards default open server-side.
    document.querySelectorAll<HTMLDetailsElement>("details[data-qvfold]").forEach((d) => {
      if (folded.has(d.dataset.qvfold as string)) d.open = false;
    });

    const onToggle = (e: Event) => {
      const d = e.target as HTMLDetailsElement;
      if (!(d instanceof HTMLDetailsElement)) return;
      const id = d.dataset.qvfold;
      if (!id) return;
      const s = readSet();
      if (d.open) s.delete(id);
      else s.add(id);
      writeSet(s);
    };

    // Expand / collapse all cards within one profile row. The button sits
    // inside <summary>: it must not fold the profile itself.
    const onClick = (e: MouseEvent) => {
      const btn = (e.target as HTMLElement | null)?.closest?.("[data-qvall]") as HTMLElement | null;
      if (btn) {
        e.preventDefault();
        e.stopPropagation();
        const prof = btn.closest("details[data-qvfold]") as HTMLDetailsElement | null;
        if (prof) {
          const open = btn.dataset.qvall === "open";
          prof.querySelectorAll<HTMLDetailsElement>("details.rt-card").forEach((d) => {
            d.open = open;
            const s = readSet();
            const id = d.dataset.qvfold || "";
            if (open) s.delete(id);
            else s.add(id);
            writeSet(s);
          });
        }
        return;
      }
      // Sub-page strip: persist the choice, then reflect it in the URL.
      const page = (e.target as HTMLElement | null)?.closest?.("[data-qvpage]") as HTMLElement | null;
      if (!page) return;
      const id = page.dataset.qvpage || "";
      if (!QV_PAGES.some(([pid]) => pid === id)) return;
      try {
        localStorage.setItem(PAGE_KEY, id);
      } catch {
        /* private mode */
      }
      router.push(id === "headroom" ? "/quota" : `/quota?page=${id}`);
    };

    document.addEventListener("toggle", onToggle, true);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("toggle", onToggle, true);
      document.removeEventListener("click", onClick);
    };
  }, [router]);

  return null;
}
