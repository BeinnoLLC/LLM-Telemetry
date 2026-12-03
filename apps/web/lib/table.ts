// Cell-sort helpers carried over verbatim from src/llm_telemetry/web/js/table.js
// (parseNum 41-59, sortValues 61-66, sortGlyph 92-94). The SSR ports render
// tables in React, so the sort runs in component state instead of on the DOM,
// but the ordering rules — K/M/B suffixes, % / pp units, trend arrows as a
// sign, empty values always last, a stable tie-break on row order — must stay
// byte-for-byte compatible with the legacy page.

const NUM_RE = /^([+\-−])?\$?(\d[\d,]*\.?\d*|\.\d+)(K|M|B|T)?(?:\s?(KB|MB|GB|TB|B))?\s*(%|pp)?(?:\s[A-Za-z][A-Za-z ]*)?$/;
const MULT: Record<string, number> = {
  K: 1e3, M: 1e6, B: 1e9, T: 1e12,
  KB: 1024, MB: 1048576, GB: 1073741824, TB: 1099511627776,
};

export type SortDir = "asc" | "desc";

/** table.js:41-59. */
export function parseNum(s: unknown): number | null {
  let t = String(s == null ? "" : s).replace(/\s+/g, " ").trim().replace(/^[~≈]\s*/, "");
  let sign = 1;
  const arrow = t.charAt(0);
  if (arrow === "↑" || arrow === "↓") {
    sign = arrow === "↓" ? -1 : 1;
    t = t.slice(1).trim();
  }
  const m = NUM_RE.exec(t);
  if (!m) return null;
  let n = parseFloat(m[2].replace(/,/g, ""));
  if (!isFinite(n)) return null;
  n *= MULT[m[4] || m[3]] || 1;
  if (m[1] === "-" || m[1] === "−") sign = -sign;
  return sign * n;
}

/** table.js:61-66: empty strings sort after numbers/words, both directions. */
export function sortValues(a: unknown, b: unknown, numeric: boolean): number {
  const ea = a == null || a === "";
  const eb = b == null || b === "";
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
  if (numeric) return Number(a) - Number(b);
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

/** table.js:92-94. */
export function sortGlyph(state: "none" | SortDir): string {
  return state === "asc" ? "▲" : state === "desc" ? "▼" : "↕";
}

/**
 * table.js sortBy/applySort on React rows instead of DOM nodes. Pinned rows
 * (data-pin="end", the rankings "Other" tail) keep their slot; empty values
 * sort last in both directions; ties keep row order.
 */
export function sortRows<T>(
  rows: readonly T[],
  pinnedOf: (row: T) => boolean,
  get: (row: T, key: string) => string,
  key: string,
  dir: SortDir,
  numeric: boolean,
): T[] {
  const pinned = rows.filter(pinnedOf);
  const body = rows.filter((r) => !pinnedOf(r));
  // table.js parses each cell once (parseNum handles K/M/% and arrows) and
  // sorts the parsed values when the column is numeric.
  const parse = (v: string): string | number => (numeric ? (parseNum(v) ?? "") : v);
  const keyed = body.map((r, i) => ({ r, i, v: parse(get(r, key)) }));
  const sign = dir === "asc" ? 1 : -1;
  keyed.sort((x, y) => {
    const xe = x.v == null || x.v === "";
    const ye = y.v == null || y.v === "";
    if (xe || ye) return sortValues(x.v, y.v, numeric) || x.i - y.i;
    return (sign * sortValues(x.v, y.v, numeric)) || x.i - y.i;
  });
  return [...keyed.map((k) => k.r), ...pinned];
}
