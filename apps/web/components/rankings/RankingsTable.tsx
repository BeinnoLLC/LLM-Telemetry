// T-24: the rankings board as a client component with sortable headers,
// restoring what enhanceTable(tbl, 'rankings') added on the legacy page
// (views.js:3710). Same rules: click a header to flip asc/desc, Enter or
// Space works, numeric columns (Tokens, Share) and the trend text sort with
// table.js parseNum semantics, and the pinned "Other" row keeps its slot at
// the bottom (table.js applySort: data-pin="end" rows never re-rank).
"use client";

import { useMemo, useState } from "react";

import { ProvMark, provMarkFor } from "@/lib/home-board/rt-mark";
import type { RankingsRowView } from "@/lib/rankings/derive";
import { sortGlyph, sortRows, type SortDir } from "@/lib/table";

const COLS = ["#", "Model", "Tokens", "Share", "Trend ⓘ"] as const;
// table.js: right-aligned th => numeric column.
const NUMERIC: Record<string, boolean> = { Tokens: true, Share: true };

function cellText(r: RankingsRowView, key: string): string {
  switch (key) {
    case "#":
      return r.rank;
    case "Model":
      return r.fullName;
    case "Tokens":
      return r.tokens;
    case "Share":
      return r.shareText;
    case "Trend ⓘ":
      return r.trend ? r.trend.text : "";
    default:
      return "";
  }
}

function TrendCell({ r }: { r: RankingsRowView }) {
  if (!r.trend)
    return (
      <span className="muted">—</span>
    );
  return (
    <span
      style={{ color: r.trend.tone === "ok" ? "var(--z-ok)" : r.trend.tone === "bad" ? "var(--z-bad)" : undefined }}
      title={r.trend.title}
    >
      {r.trend.text}
    </span>
  );
}

export default function RankingsTable({
  rows,
  ntop,
  provmap,
}: {
  rows: RankingsRowView[];
  ntop: number;
  /** views.js MODEL_PROV: billing evidence rows -> short model -> prov key. */
  provmap?: Record<string, string> | null;
}) {
  const [st, setSt] = useState<{ key: string; dir: SortDir } | null>(null);
  const sorted = useMemo(() => {
    if (!st) return rows;
    return sortRows(rows, (r) => !!r.other, cellText, st.key, st.dir, !!NUMERIC[st.key]);
  }, [rows, st]);
  const flip = (key: string) =>
    setSt((cur) => (cur && cur.key === key ? (cur.dir === "asc" ? { key, dir: "desc" } : { key, dir: "asc" }) : { key, dir: "asc" }));
  return (
    <table className="rk-table dt">
      <thead>
        <tr>
          {COLS.map((key, i) => {
            const active = st?.key === key;
            const glyphState = active ? st!.dir : "none";
            const sortAttr = active ? (st!.dir === "asc" ? "ascending" : "descending") : "none";
            return (
              <th
                key={key}
                className={`lbl ${NUMERIC[key] || i === 2 || i === 4 ? "rk-th-r" : "rk-th-l"}${NUMERIC[key] ? " num" : ""}`}
                aria-sort={sortAttr}
              >
                <button
                  type="button"
                  className="dt-sort"
                  onClick={() => flip(key)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      flip(key);
                    }
                  }}
                >
                  {key === "Trend ⓘ" ? (
                    <span
                      title="Each row compares the second half of the selected window against its first half, in share-of-tokens percentage points — that is what collect_rankings.py computes, so it is not always a 7-day trend."
                      style={{ cursor: "help", borderBottom: "1px dotted currentColor" }}
                    >
                      Trend ⓘ
                    </span>
                  ) : (
                    key
                  )}
                  <span className="dt-ar" aria-hidden="true">
                    {sortGlyph(glyphState)}
                  </span>
                </button>
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {sorted.map((r, i) => (
          <tr key={`${r.model}-${i}`} className={r.other ? "rk-other" : undefined} data-pin={r.other ? "end" : undefined}>
            <td className="muted">{r.rank}</td>
            <td title={r.fullName}>
              <ProvMark prov={provMarkFor(provmap, r.model)} size={16} /> {r.model}
              {r.other ? (
                <span
                  className="muted"
                  title={`${r.otherModels} more ranked models plus the long tail, outside this board's top ${ntop}`}
                >
                  {" "}
                  ({r.otherModels} more)
                </span>
              ) : null}
            </td>
            <td className="num">{r.tokens}</td>
            <td>
              <span className="bar">
                <span
                  className={r.other ? "muted" : undefined}
                  style={{ width: `${r.share.toFixed(1)}%`, background: r.barColor }}
                />
              </span>{" "}
              {r.shareText}
            </td>
            <td className="num">
              <TrendCell r={r} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
