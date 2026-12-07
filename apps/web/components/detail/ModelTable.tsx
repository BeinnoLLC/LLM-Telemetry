"use client";

// T-25 RUN A: Detail per-model table, ported from views.js:896-924. The
// aggregate arrives derived (deriveModelTable); the CSV button reads the same
// rows and quotes with the legacy tblCsv rules (views.js:927-934), so the
// file can never contain a row the user cannot see.
import { colorOfModel, colorOfProvider, providerMark } from "@/lib/usage-cost/usage";
import { HEXAGON_PATH } from "@/lib/home-board/provider-icons";
import { fmtB } from "@/lib/home-board/format";
import { costCell } from "@/lib/usage-cost/cost";
import { modelCostState, modelTableMax } from "@/lib/detail/derive";
import type { ModelTableRow } from "@/lib/detail/types";

/** views.js tblCsv — RFC 4180 quoting, CRLF, header always written. */
export function csvLines(header: readonly string[], rows: readonly string[][]): string {
  const cell = (v: unknown): string => {
    const s = v == null ? "" : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const line = (a: readonly string[]) => a.map(cell).join(",");
  return [line(header)].concat(rows.map(line)).join("\r\n") + "\r\n";
}

export function csvFilename(from: string, to: string): string {
  const clean = (v: string) => (v ? v.replace(/[^\w.-]+/g, "-") : "all");
  return `llm-telemetry-models-${clean(from)}_${clean(to)}.csv`;
}

export function exportCsv(
  rows: readonly ModelTableRow[],
  from: string,
  to: string,
): number {
  const header = [
    "Model", "Provider", "Calls", "In", "Out", "Cache",
    "↑ Up (est)", "↓ Down (est)", "Est. cost", "Tasks",
  ];
  const body = rows.map((r) => [
    r.model,
    r.provider,
    String(r.calls),
    r.inp.toLocaleString(),
    r.outp.toLocaleString(),
    r.cache.toLocaleString(),
    fmtB(r.up),
    fmtB(r.down),
    costCell(r.est, r.local, modelCostState(r)).text,
    r.tasks.join(", "),
  ]);
  const csv = csvLines(header, body);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = csvFilename(from, to);
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return body.length;
}

const HEAD = "muted text-[length:var(--fs-xs)] uppercase tracking-wide";

export default function ModelTable({
  rows,
  from,
  to,
  id = "tbl",
}: {
  rows: readonly ModelTableRow[];
  from: string;
  to: string;
  id?: string;
}) {
  const mx = modelTableMax(rows);
  return (
    <div className="dtable-wrap">
      <div className="dtable-bar">
        <span className="muted" data-rows={rows.length}>
          {rows.length} model{rows.length === 1 ? "" : "s"} in range
        </span>
        <button
          type="button"
          id="csvbtn"
          className="csvbtn chip"
          data-testid="detail-csv"
          onClick={() => exportCsv(rows, from, to)}
        >
          CSV
        </button>
      </div>
      <table>
        <tbody id={id}>
          <tr className={HEAD}>
            <th className="dt-th-l">Model</th>
            <th className="dt-th-l">Provider</th>
            <th className="num">Calls</th>
            <th className="num">In</th>
            <th className="num">Out</th>
            <th className="num">Cache</th>
            <th className="num" title="Estimated bytes uploaded. Tokens x 4.68, not measured. Includes cache reads: prefix caching re-sends the prompt.">
              ↑ Up (est)
            </th>
            <th className="num" title="Estimated bytes downloaded. Tokens x 4.68, not measured.">
              ↓ Down (est)
            </th>
            <th className="num">Est. cost</th>
            <th className="dt-th-l pl">Tasks</th>
          </tr>
          {!rows.length ? (
            <tr id="tblempty">
              <td colSpan={10} className="muted">
                No calls in this range. Widen the from/to dates.
              </td>
            </tr>
          ) : (
            rows.map((r) => {
              const cost = costCell(r.est, r.local, modelCostState(r));
              return (
                <tr
                  key={`${r.model}|${r.provider}`}
                  data-model={r.model}
                  data-cost={r.local ? "local" : "other"}
                  style={{ borderTop: "1px solid var(--border)" }}
                >
                  <td>
                    <span className="modelcell">
                      <i className="mswatch" style={{ background: colorOfModel(r.model) }} />
                      <svg
                        className="prov-mark"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        style={{ width: 12, height: 12, color: colorOfProvider(r.provider) }}
                      >
                        <path d={providerMark(r.provider) ?? HEXAGON_PATH} fill="currentColor" />
                      </svg>
                      <span className="dt-modelname" style={{ color: colorOfModel(r.model) }}>
                        {r.model}
                      </span>
                    </span>
                  </td>
                  <td>
                    <span
                      className="dt-prov-badge"
                      style={{
                        color: colorOfProvider(r.provider),
                        borderColor: colorOfProvider(r.provider),
                      }}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                        style={{ width: 12, height: 12 }}
                      >
                        <path d={providerMark(r.provider) ?? HEXAGON_PATH} fill="currentColor" />
                      </svg>
                      {r.provider}
                    </span>
                  </td>
                  <td className="num">{r.calls.toLocaleString()}</td>
                  <td className="num">{r.inp.toLocaleString()}</td>
                  <td className="num">{r.outp.toLocaleString()}</td>
                  <td className="num">{r.cache.toLocaleString()}</td>
                  <td className="num bwup">{fmtB(r.up)}</td>
                  <td className="num bwdown">{fmtB(r.down)}</td>
                  <td className="num" title={cost.title || undefined}>
                    {cost.text}
                  </td>
                  <td className="dt-taskcell">
                    <span
                      className="taskbar"
                      style={{
                        height: 4,
                        borderRadius: 2,
                        background: colorOfModel(r.model),
                        width: `${Math.max(3, (r.calls / mx) * 100)}%`,
                      }}
                    />
                    <span className="muted text-[length:var(--fs-xs)]">{r.tasks.join(", ")}</span>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
