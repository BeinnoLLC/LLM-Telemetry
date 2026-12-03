"use client";

// T-24: Recent failures card (views.js renderFailures 2694-2783). Interactive
// on the legacy page — kind/model filter chips, a sortable header row and a
// group list — so it is a client component here. Filter state lives in
// React state instead of module globals, but the reset semantics carry over:
// a stale selection whose kind/model vanished from the payload drops back to
// "all" (views.js:2705-2706).
import { useMemo, useState } from "react";

import { ProvMark, provMarkFor } from "@/lib/home-board/rt-mark";
import {
  colorOf,
  failMsgHuman,
  fk,
  groupFailures,
  short,
  type FailureGroup,
} from "@/lib/health/derive";
import type { FailureEvent } from "@/lib/health/types";

type SortLabel = "Kind" | "Model" | "When" | "Count";
interface SortState {
  label: SortLabel;
  dir: "asc" | "desc";
}

const FKEY: Record<SortLabel, (g: FailureGroup) => string | number> = {
  Kind: (g) => g.kind,
  Model: (g) => short(g.model),
  When: (g) => g.last,
  Count: (g) => g.n,
};

// views.js table.js sortValues — numeric when the column is Count, else
// locale string compare with the sort direction multiplied in.
function sortValues(
  a: string | number,
  b: string | number,
  numeric: boolean,
): number {
  if (numeric) {
    const na = typeof a === "number" ? a : parseFloat(String(a)) || 0;
    const nb = typeof b === "number" ? b : parseFloat(String(b)) || 0;
    return na - nb;
  }
  return String(a).localeCompare(String(b));
}

export default function HealthClient({ failures, provmap }: { failures: FailureEvent[]; provmap?: Record<string, string> | null }) {
  // Stable identity for the memo deps: the prop array is rebuilt by the
  // server render each navigation, but the memos below must not re-fire on
  // an identical payload identity.
  const F = useMemo(() => failures || [], [failures]);
  const [failKind, setFailKind] = useState("all");
  const [failModel, setFailModel] = useState("all");
  const [sort, setSort] = useState<SortState | null>(null);

  // A filter for a kind that never happened is noise — build from the data.
  const kinds = useMemo(() => {
    const m: Record<string, number> = {};
    F.forEach((f) => {
      const k = f.kind || "";
      m[k] = (m[k] || 0) + 1;
    });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [F]);
  const models = useMemo(() => {
    const m: Record<string, number> = {};
    F.forEach((f) => {
      const k = short(f.model);
      m[k] = (m[k] || 0) + 1;
    });
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [F]);

  // Drop a stale selection when that kind/model vanished from the payload
  // (the legacy module-global check, applied to current state).
  const kind = failKind !== "all" && !kinds.some(([k]) => k === failKind)
    ? "all"
    : failKind;
  const model = failModel !== "all" && !models.some(([m]) => m === failModel)
    ? "all"
    : failModel;

  const rows = F.filter(
    (f) =>
      (kind === "all" || f.kind === kind) &&
      (model === "all" || short(f.model) === model),
  );
  const groups = groupFailures(rows);

  // views.js:2740-2745 — column sort with the legacy toggle direction.
  if (sort) {
    const key = FKEY[sort.label];
    const sign = sort.dir === "asc" ? 1 : -1;
    groups.sort(
      (a, b) => sign * sortValues(key(a), key(b), sort.label === "Count"),
    );
  }

  const chip = (
    active: boolean,
    kindKey: string,
    label: string,
    col: string | undefined,
    n?: number,
    onPick?: () => void,
  ) => (
    <button
      type="button"
      className={`fchip${active ? " on" : ""}`}
      data-fk={kindKey === "fk" ? label : undefined}
      data-fm={kindKey === "fm" ? label : undefined}
      onClick={onPick}
      style={
        active && col
          ? { borderColor: col, color: col }
          : undefined
      }
    >
      {label}
      {n !== undefined ? <span className="muted">{n}</span> : null}
    </button>
  );

  return (
    <div>
      <div id="failfilters" className="ffwrap mb-2.5">
        <div className="ffrow">
          <span className="fflbl">Kind</span>
          {chip(
            kind === "all",
            "fk",
            "all",
            "var(--accent)",
            F.length,
            () => setFailKind("all"),
          )}
          {kinds.map(([k, n]) =>
            chip(
              kind === k,
              "fk",
              k,
              fk(k).c,
              n,
              () => setFailKind(k),
            ),
          )}
        </div>
        {models.length > 1 ? (
          <div className="ffrow">
            <span className="fflbl">Model</span>
            {chip(true, "fm", "all models", undefined, undefined, () =>
              setFailModel("all"),
            )}
            {models.map(([m, n]) =>
              chip(
                model === m,
                "fm",
                m,
                colorOf(m),
                n,
                () => setFailModel(m === "all models" ? "all" : m),
              ),
            )}
          </div>
        ) : null}
      </div>

      <div id="failsort" className="fsort" role="row">
        {groups.length
          ? (Object.keys(FKEY) as SortLabel[]).map((l) => {
              const on = sort && sort.label === l;
              const st = on ? (sort!.dir === "asc" ? "ascending" : "descending") : "none";
              return (
                <span key={l} role="columnheader" aria-sort={st}>
                  <button
                    type="button"
                    className="dt-sort"
                    onClick={() => {
                      setSort(
                        sort && sort.label === l && sort.dir === "asc"
                          ? { label: l, dir: "desc" }
                          : { label: l, dir: "asc" },
                      );
                    }}
                  >
                    {l}
                    <span className="dt-ar" aria-hidden="true">
                      {st === "ascending" ? "▲" : st === "descending" ? "▼" : "↕"}
                    </span>
                  </button>
                </span>
              );
            })
          : null}
      </div>

      <div
        id="faillist"
        className="flex flex-col gap-1.5"
        style={{ maxHeight: "clamp(260px,38vh,520px)", overflowY: "auto", paddingRight: 4 }}
      >
        {!groups.length ? (
          <div className="empty">
            <div className="e-ico" aria-hidden="true">✓</div>
            <div className="e-msg">
              {F.length
                ? "No failures match this filter."
                : "No failures recorded in the last 7 days."}
            </div>
            {F.length ? (
              <div className="e-hint">
                Clear the kind/model filter above to see everything.
              </div>
            ) : null}
          </div>
        ) : (
          groups.map((g, i) => (
            <div
              key={i}
              className="flex items-start gap-2 text-[length:var(--fs-xs)] py-0.5 frow"
              data-n={g.n}
            >
              <span
                className="text-[length:var(--fs-xs)] px-1 rounded shrink-0 fkind"
                style={{
                  background: `color-mix(in srgb,${fk(g.kind).c} 13%,transparent)`,
                  color: fk(g.kind).c,
                }}
              >
                {fk(g.kind).t}
              </span>
              <span
                className="shrink-0 text-[length:var(--fs-md)] font-semibold truncate fmodel"
                style={{ color: colorOf(short(g.model)) }}
                title={short(g.model)}
              >
                <ProvMark prov={provMarkFor(provmap, g.model)} size={14} /> {short(g.model)}
              </span>
              <span className="muted shrink-0 text-[length:var(--fs-xs)] fwhen">
                {g.n > 1 && g.first.slice(5, 16) !== g.last.slice(5, 16)
                  ? `${g.first.slice(5, 16)} → ${g.last.slice(11, 16)}`
                  : g.last.slice(5, 16)}
              </span>
              <span className="truncate text-[length:var(--fs-xs)] fmsg" title={g.raw}>
                {failMsgHuman(g.msg)}
              </span>
              <span
                className="fcnt shrink-0"
                title={g.n > 1 ? `${g.n} identical failures` : undefined}
                style={g.n > 1 ? undefined : { visibility: "hidden" }}
              >
                {g.n > 1 ? `×${g.n}` : ""}
              </span>
            </div>
          ))
        )}
      </div>

      <div id="failcount" className="muted text-[length:var(--fs-xs)] mt-2">
        {rows.length === F.length
          ? `${F.length} failures in ${groups.length} groups · last 7 days`
          : `${rows.length} of ${F.length} failures (${groups.length} groups)`}
      </div>
    </div>
  );
}
