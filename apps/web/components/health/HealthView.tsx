// T-24: Health view (server). Mirrors the legacy Health page markup
// class-for-class: dashboard.html's data-view="Health" section and the
// renderers renderHealthSummary / renderStalePolicy / renderHealth /
// renderLifecycle / renderOutcomes / renderToolReliability / renderDeleg.
// The failures card (filter + sort + list) is interactive and lives in
// HealthClient.tsx. All numbers come from derive.ts, which ports the legacy
// formulas verbatim; nothing is invented when a payload is empty — cards
// hide, exactly as the legacy hidden flags did.
import Link from "next/link";

import { ProvMark, provMarkFor } from "@/lib/home-board/rt-mark";
import {
  FAILTRACK,
  colorOf,
  costStaleNote,
  delegDerived,
  fk,
  healthSummary,
  outcomeBySource,
  outcomeKpis,
  pressureRows,
  rateColor,
  short,
  staleRows,
  toolRows,
} from "@/lib/health/derive";
import type {
  AnalyticsData,
  FailureEvent,
  HealthProfile,
} from "@/lib/health/types";
import type { HealthRow } from "@/lib/health/types";

import HealthClient from "./HealthClient";

function Icon({ name }: { name: "check" | "alert" | "layers" | "target" }) {
  // palette.js icon(name) — Feather-style stroke paths (views.js summary cards).
  const paths: Record<string, string> = {
    layers:
      '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
    check:
      '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    alert:
      '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    target:
      '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  };
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: paths[name] || "" }}
    />
  );
}

export default function HealthView({
  data,
  profileKey,
  profile,
  project,
  provmap,
}: {
  data: AnalyticsData;
  profileKey: string | null;
  profile: HealthProfile | undefined;
  project: string;
  /** views.js MODEL_PROV: billing evidence rows -> short model -> prov key. */
  provmap?: Record<string, string> | null;
}) {
  const H: HealthRow[] = (
    // views.js:2405-2420 — zero-call rows dropped; a filtered project scopes
    // which rows appear, never the rates themselves.
    profile?.health || []
  ).filter((h) => (h.total ?? 0) > 0);
  const F: FailureEvent[] = profile?.failures_recent || [];
  const summary = healthSummary(H, F);
  const stale = staleRows(data.stale);
  const costNote = costStaleNote(data.stale);
  const pressure = pressureRows(profile?.compression_pressure);
  const outcomes = profile?.outcomes || null;
  const outKpis = outcomeKpis(outcomes || {});
  const bySource = outcomeBySource(outcomes || {});
  const silent = (outcomes?.silent || []).slice(0, 20);
  const reapTrend = outcomes?.reap_trend || [];
  const tools = toolRows(profile?.tools);
  const cmds = profile?.terminal_top_fail_commands || [];
  const deleg = delegDerived(profile?.delegations);

  return (
    <main
      className="view"
      data-view="Health"
      data-health-profile={profileKey ?? "n/a"}
    >
      {/* Order follows the question a reader brings here: "is anything
          failing?" (headline strip) → "which model?" (success rate) →
          "what exactly?" (failures) → the narrowest slice, last. */}
      <div id="hsummary" className="hsum mb-3">
        {summary.map((c, i) => (
          <div className="card hsumc" key={i}>
            <span
              className="kpi-badge"
              style={{
                background: `color-mix(in srgb,${c.color || "var(--muted)"} 14%,var(--card))`,
                color: c.color || "var(--muted)",
                boxShadow: `inset 0 0 0 1px color-mix(in srgb,${c.color || "var(--muted)"} 30%,transparent)`,
              }}
            >
              <span className="kpi-icon" aria-hidden="true">
                <Icon name={c.icon} />
              </span>
            </span>
            <div className="hsumv" style={c.color ? { color: c.color } : undefined}>
              {c.value}
              {c.extra ? (
                <span className="muted" style={{ fontSize: "var(--fs-md)" }}>
                  {" "}
                  {c.extra}
                </span>
              ) : null}
            </div>
            <div className="hsuml">{c.label}</div>
            {c.sub ? <div className="muted hsums">{c.sub}</div> : null}
          </div>
        ))}
      </div>

      <div className="card p-4 mb-3">
        <div className="lbl mb-2.5 hhdr">
          Data sources
          <span className="muted hsub">age against the stale policy</span>
        </div>
        <div id="datasources" className="dsrc-wrap">
          {stale.length ? (
            <table className="dsrc">
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Age</th>
                  <th>Policy</th>
                  <th>Timer</th>
                  <th>Last error</th>
                </tr>
              </thead>
              <tbody>
                {stale.map((r) => (
                  <tr key={r.key} data-source={r.key} data-fresh-state={r.state}>
                    <td>{r.name}</td>
                    <td className="dsrc-age">{r.ageLabel}</td>
                    <td>{r.policy}</td>
                    <td>{r.timer}</td>
                    <td>
                      {r.lastError ? (
                        r.lastError
                      ) : (
                        <span className="muted">none</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="muted p-4">No freshness policy in this build.</div>
          )}
        </div>
        {costNote ? (
          <div className="muted mt-2" id="coststale" style={{ fontSize: "var(--fs-xs)" }}>
            {costNote}
          </div>
        ) : null}
      </div>

      <div className="card p-4 mb-3">
        <div className="lbl mb-2.5 hhdr">
          Success rate by model
          <span className="muted hsub">
            most failures first · faded rows have under 5 calls
          </span>
        </div>
        <div id="healthgrid" className="flex flex-col gap-1.5">
          {!H.length ? (
            <div className="empty">
              <div className="e-ico" aria-hidden="true">∅</div>
              <div className="e-msg">
                {project
                  ? `No calls recorded for "${project}" in this range.`
                  : "No calls recorded."}
              </div>
            </div>
          ) : (
            H.slice(0, 14).map((h, i) => {
              const r = h.rate ?? null;
              const col = rateColor(r);
              // A 0% on one call and a 0% on a thousand are different claims;
              // fade the thin ones so they do not read as outages.
              const thin = (h.total ?? 0) < 5;
              const total = h.total ?? 0;
              const kinds = Object.entries(h.kinds || {});
              const okPct = (((h.ok ?? 0) / total) * 100).toFixed(2);
              const chips = kinds
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3);
              const count = h.fail
                ? `${(h.ok ?? 0).toLocaleString()} of ${total.toLocaleString()} · ${h.fail.toLocaleString()} failed`
                : `${(h.ok ?? 0).toLocaleString()} of ${total.toLocaleString()}`;
              return (
                <div
                  className={`flex items-center gap-2.5 hrow${thin ? " hthin" : ""}`}
                  key={i}
                  title={thin ? "Fewer than 5 calls — too few to judge" : undefined}
                >
                  <div
                    className="hname text-[length:var(--fs-md)] font-semibold truncate"
                    style={{ width: 172, color: colorOf(short(h.model)) }}
                    title={short(h.model)}
                  >
                    <ProvMark prov={provMarkFor(provmap, h.model)} size={14} />{" "}
                    {short(h.model)}
                  </div>
                  <div
                    className="hbar flex-1 flex h-[9px] rounded overflow-hidden"
                    style={{
                      background:
                        h.fail === total ? FAILTRACK : "var(--border)",
                    }}
                  >
                    <div
                      style={{ width: `${okPct}%`, background: "var(--c-green)" }}
                    />
                    {kinds.map(([k, v]) => (
                      <div
                        key={k}
                        title={`${fk(k).t}: ${v}`}
                        style={{
                          width: `${((v / total) * 100).toFixed(2)}%`,
                          background: fk(k).c,
                        }}
                      />
                    ))}
                  </div>
                  <div
                    className="hrate text-[length:var(--fs-xs)] font-semibold text-right"
                    style={{ width: 52, color: col }}
                  >
                    {r === null ? "—" : `${r}%`}
                  </div>
                  <div
                    className="hcount text-[length:var(--fs-xs)] muted text-right"
                    style={{ width: 150 }}
                  >
                    {count}
                  </div>
                  <div
                    className="hchips flex gap-1 shrink-0 flex-wrap"
                    style={{ width: 170 }}
                  >
                    {chips.map(([k, v]) => (
                      <span
                        key={k}
                        className="text-[length:var(--fs-xs)] px-1 rounded"
                        style={{
                          background: `color-mix(in srgb,${fk(k).c} 13%,transparent)`,
                          color: fk(k).c,
                        }}
                      >
                        {fk(k).t} {v}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="card p-4 mb-3">
        <div className="lbl mb-2.5 hhdr">
          Recent failures
          <span className="muted hsub">identical errors grouped</span>
          <Link
            href="/logs"
            id="tolog"
            className="chip"
            style={{
              marginLeft: "auto",
              fontSize: "var(--fs-xs)",
              textTransform: "none",
              letterSpacing: 0,
            }}
          >
            Open live logs →
          </Link>
        </div>
        {/* Filter chips are built from the data, so a kind only appears when
            it actually occurred; counts make a burst obvious before you read
            a row. Interactive: HealthClient. */}
        <HealthClient failures={F} provmap={provmap} />
      </div>

      {/* P9-04 (#81): session-lifecycle panel — compression-pressure sessions
          only. Hidden entirely (not just empty) when no session in the window
          has compression pressure. */}
      {pressure.count ? (
        <div className="card p-4 mb-3" id="lifecard">
          <div className="lbl mb-2.5 hhdr">
            Session lifecycle
            <span className="muted hsub">compression pressure · last 30 days</span>
          </div>
          <div className="muted text-[length:var(--fs-xs)] mb-1">
            Compression pressure — {pressure.count} session(s)
          </div>
          <div className="flex flex-col gap-1.5">
            {pressure.rows.map((s, i) => (
              <div key={i}>
                <div className="flex items-center gap-2 text-[length:var(--fs-xs)] py-0.5">
                  <span className="truncate flex-1" title={s.title}>
                    {s.title}
                  </span>
                  {s.bits ? <span className="muted">{s.bits}</span> : null}
                  {s.error ? (
                    <span style={{ color: "var(--z-bad)" }} title="error">
                      error
                    </span>
                  ) : null}
                </div>
                {s.error ? (
                  <div
                    className="text-[length:var(--fs-xs)] muted pl-1"
                    style={{ overflowWrap: "anywhere" }}
                  >
                    {s.errorText}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* P10-03 (#91): session outcomes — silent ends are NEVER folded into
          "ok". Hidden when no sessions ended. */}
      {outKpis.length ? (
        <div className="card p-4 mb-3" id="outcard">
          <div className="lbl mb-2.5 hhdr">
            Session outcomes
            <span className="muted hsub">how sessions ended · last 30 days</span>
          </div>
          <div id="outkpis" className="dkpis mb-3">
            {outKpis.map((k, i) => (
              <div className="dkpi" key={i}>
                <div className="dkv" style={k.color ? { color: k.color } : undefined}>
                  {k.value}
                </div>
                <div className="dkl">{k.label}</div>
              </div>
            ))}
          </div>
          <div id="outbysource" className="flex flex-col gap-1.5 mb-3">
            {bySource.map((s, i) => (
              <div
                key={i}
                className="flex items-center gap-2 flex-wrap text-[length:var(--fs-xs)]"
              >
                <span className="font-semibold" style={{ minWidth: "5rem" }}>
                  {s.src} <span className="muted">({s.srcTotal})</span>
                </span>
                {s.chips.map((c, j) => (
                  <span
                    key={j}
                    className="text-[length:var(--fs-xs)] px-2 py-1 rounded"
                    style={
                      c.abnormal
                        ? {
                            background:
                              "color-mix(in srgb,var(--z-bad) 13%,var(--card))",
                            color: "var(--z-bad)",
                            border: "1px solid color-mix(in srgb,var(--z-bad) 33%,transparent)",
                          }
                        : {
                            background: "var(--bg)",
                            color: "var(--muted)",
                            border: "1px solid var(--border)",
                          }
                    }
                    title={`${c.reason}: ${c.n} session(s)`}
                  >
                    {c.abnormal ? "⚠ " : ""}
                    {c.label} <b>{c.n}</b>
                  </span>
                ))}
              </div>
            ))}
          </div>
          {reapTrend.length ? (
            <div id="outreaptrend">
              <div className="muted text-[length:var(--fs-xs)] mb-1">
                Orphan reaps per day
              </div>
              <div className="flex flex-wrap gap-1">
                {reapTrend.map((t, i) => (
                  <span
                    key={i}
                    className="text-[length:var(--fs-xs)] px-1.5 py-0.5 rounded"
                    style={{
                      background: "color-mix(in srgb,var(--z-bad) 13%,var(--card))",
                      color: "var(--z-bad)",
                      border: "1px solid color-mix(in srgb,var(--z-bad) 33%,transparent)",
                    }}
                    title={t.date || ""}
                  >
                    {(t.date || "").slice(5)}: {t.n ?? 0}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
          {silent.length ? (
            <div id="outsilentlist" className="flex flex-col gap-1.5 mt-2">
              <div className="muted text-[length:var(--fs-xs)] mb-1">
                Ended silently — {silent.length} session(s)
              </div>
              {silent.map((s, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 text-[length:var(--fs-xs)] py-0.5"
                >
                  <span
                    className="chip lntimelinebtn truncate flex-1"
                    style={{ textAlign: "left" }}
                    title={`${s.title || ""} — view timeline`}
                  >
                    {s.title || ""}
                  </span>
                  <span className="muted">
                    {s.source || ""} · {s.model || ""}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* P10-04 (#92): tool reliability — the collector already classified
          ok/fail/unknown server-side; this renders the aggregate only. */}
      {tools.length ? (
        <div className="card p-4 mb-3" id="toolcard">
          <div className="lbl mb-2.5 hhdr">
            Tool reliability
            <span className="muted hsub">
              fail rate and wasted tokens per tool · last 30 days
            </span>
          </div>
          <div id="toolrows" className="flex flex-col gap-1">
            {tools.map((t, i) => (
              <div
                key={i}
                className="flex items-center gap-2 text-[length:var(--fs-xs)] py-1"
                style={{ borderBottom: "1px solid var(--border)" }}
              >
                <span className="font-semibold flex-1">{t.name}</span>
                <span className="muted">{t.calls.toLocaleString()} calls</span>
                <span
                  style={{
                    ...(t.rateColor ? { color: t.rateColor } : {}),
                    minWidth: "3.5rem",
                    textAlign: "right",
                  }}
                >
                  {t.rateText}
                </span>
                {t.arrow ? (
                  <span
                    style={{
                      color: t.arrow.up ? "var(--c-red)" : "var(--c-green)",
                    }}
                    title={t.arrow.title}
                  >
                    {t.arrow.up ? "↑" : "↓"}
                  </span>
                ) : (
                  <span className="muted">→</span>
                )}
                <span
                  className="muted"
                  title="tokens consumed by failing results"
                  style={{ minWidth: "5rem", textAlign: "right" }}
                >
                  {t.wasted}
                </span>
              </div>
            ))}
          </div>
          {cmds.length ? (
            <div id="toolcmds" className="mt-3">
              <div className="muted text-[length:var(--fs-xs)] mb-1">
                Top failing terminal commands
              </div>
              <div className="flex flex-wrap gap-1">
                {cmds.map((c, i) => (
                  <span
                    key={i}
                    className="text-[length:var(--fs-xs)] px-2 py-1 rounded"
                    style={{
                      background: "color-mix(in srgb,var(--z-bad) 13%,var(--card))",
                      color: "var(--z-bad)",
                      border: "1px solid color-mix(in srgb,var(--z-bad) 33%,transparent)",
                    }}
                  >
                    {c.cmd} <b>{c.n ?? 0}</b>
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Delegated runs (#90): measured by the runtime, never inferred from
          message text. Hidden when the payload has no delegations. */}
      {deleg.visible ? (
        <div className="card p-4" id="delegcard">
          <div className="lbl mb-2.5">
            Delegated runs
            <span
              className="muted"
              style={{ textTransform: "none", letterSpacing: 0, fontWeight: 400 }}
            >
              {" "}
              — outcomes recorded by the runtime
            </span>
          </div>
          <div id="delegkpi" className="dkpis mb-3">
            {deleg.kpis.map((k, i) => (
              <div className="dkpi" key={i}>
                <span className={`dkpi-n ${k.cls}`}>{k.n}</span>
                <span className="lbl">{k.label}</span>
              </div>
            ))}
          </div>
          <div className="grid-2 gap-4">
            <div>
              <div className="lbl mb-2">Completion rate by model</div>
              <div id="delegmodels" className="flex flex-col gap-1.5">
                {deleg.models.length ? (
                  deleg.models.map((m, i) => (
                    <div className="drow" key={i}>
                      <div className="dname" title={m.model}>
                        <ProvMark prov={provMarkFor(provmap, m.model)} size={14} />{" "}
                        {short(m.model)}
                      </div>
                      <div className="dbar">
                        <span style={{ width: `${m.w}%` }} className={m.cls} />
                      </div>
                      <div className={`dpct ${m.cls}`}>{m.rate}%</div>
                      <div className="dmeta muted">{m.meta}</div>
                    </div>
                  ))
                ) : (
                  <div className="muted text-[length:var(--fs-xs)]">No child runs.</div>
                )}
              </div>
              <div className="lbl mb-2 mt-3">Why runs ended early</div>
              <div id="delegreasons" className="flex gap-1.5 flex-wrap">
                {deleg.reasons.length ? (
                  deleg.reasons.map((r, i) => (
                    <span key={i} className="chip" style={{ textTransform: "none" }}>
                      {r.k} <b>{r.v}</b>
                    </span>
                  ))
                ) : (
                  <span className="muted text-[length:var(--fs-xs)]">
                    No failures in range.
                  </span>
                )}
              </div>
            </div>
            <div>
              <div className="lbl mb-2">
                Tool success inside runs{" "}
                <span
                  className="muted"
                  style={{ textTransform: "none", letterSpacing: 0, fontWeight: 400 }}
                >
                  — measured
                </span>
              </div>
              <div id="delegtools" className="flex flex-col gap-1.5">
                {deleg.tools.length ? (
                  deleg.tools.map((t, i) => (
                    <div className="drow" key={i}>
                      <div className="dname">{t.tool}</div>
                      <div className="dbar">
                        <span style={{ width: `${t.w}%` }} className={t.cls} />
                      </div>
                      <div className={`dpct ${t.cls}`}>{t.rate}%</div>
                      <div className="dmeta muted">{t.meta}</div>
                    </div>
                  ))
                ) : (
                  <div className="muted text-[length:var(--fs-xs)]">
                    No tool calls recorded.
                  </div>
                )}
              </div>
              <div className="lbl mb-2 mt-3">Recent runs</div>
              <div
                id="deleglist"
                className="flex flex-col gap-1"
                style={{ maxHeight: "clamp(160px,22vh,300px)", overflowY: "auto", paddingRight: 4 }}
              >
                {deleg.recent.length ? (
                  deleg.recent.map((r, i) => (
                    <div className="ditem" key={i}>
                      <span className={`ddot ${r.ok ? "ok" : "bad"}`} />
                      <div className="dgoal" title={r.goal}>
                        {r.goal}
                      </div>
                      <div className="muted text-[length:var(--fs-xs)]">
                        <ProvMark prov={provMarkFor(provmap, r.model)} size={12} />{" "}
                        {short(r.model)} · {r.when}
                        {r.why ? ` · ${r.why}` : ""}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="muted text-[length:var(--fs-xs)]">Nothing yet.</div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
