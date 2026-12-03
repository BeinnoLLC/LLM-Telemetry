// T-24: Router view port (legacy ticket #130). Server component that mirrors
// the legacy routerview.js markup class for class: sub-page strip, one
// <details> section per profile, and the same cards (flow, chart, matrix,
// decisions, workers, providers). Client behaviour (fold persistence, search
// filter, expand/collapse-all) is wired by <RouterClient/>. No numbers are
// invented: every value comes from router-data.json via lib/router/derive.
import Link from "next/link";
import { Fragment } from "react";
import { HEXAGON_PATH } from "@/lib/home-board/provider-icons";
import type { ReactNode } from "react";

import {
  RT_PAGES,
  RT_COMPACT_AT,
  rtAuthSpec,
  rtAuthTable,
  rtChart,
  rtChain,
  rtDecisions,
  rtHue,
  rtLogoSpec,
  ROUTER_SVG,
  rtMatrix,
  rtPageGet,
  rtWorkers,
} from "@/lib/router/derive";
import type {
  RouterData,
  RouterEndpoint,
  RouterProfile,
} from "@/lib/router/types";

export function RtLogo({ prov, size }: { prov?: string | null; size?: number }) {
  const s = rtLogoSpec(prov);
  const px = size || 18;
  const d = s.svg ? ROUTER_SVG[s.svg] : null;
  return (
    <span
      className="rt-logo"
      title={s.name}
      role="img"
      aria-label={s.name}
      style={{ "--c": `var(${s.c})`, "--px": `${px}px` } as React.CSSProperties}
    >
      {d ? (
        <svg className="rt-logo-svg" viewBox="0 0 24 24" aria-hidden="true">
          <path d={d} />
        </svg>
      ) : s.mono ? (
        <span className="rt-mono">{s.mono}</span>
      ) : (
        // No brand path and no legacy mono tile: the neutral hexagon icon.
        // Letters are banned as a fallback everywhere in this app.
        <svg className="rt-logo-svg" viewBox="0 0 24 24" aria-hidden="true">
          <path d={HEXAGON_PATH} />
        </svg>
      )}
    </span>
  );
}

// routerview.js:68-75 — model + provider mark + decision hits.
function RtModel({ e, hits }: { e?: RouterEndpoint | null; hits?: Record<string, number> }) {
  if (!e || !e.model) return <span className="muted">—</span>;
  const n = hits ? hits[`${e.model}@${e.provider}`] || 0 : 0;
  const title = `${e.model} via ${e.provider}${e.url ? ` · ${e.url}` : ""}`;
  return (
    <span className="rt-model" title={title}>
      <RtLogo prov={e.prov} />
      <span className="rt-mname">{e.model}</span>
      <span className="rt-slot">{e.provider}</span>
      {n ? (
        <span className="rt-hits" title="router decisions in the window">
          {n}×
        </span>
      ) : null}
    </span>
  );
}

// routerview.js:84-93 — auth + status chips.
function RtAuthBadge({ type }: { type?: string }) {
  if (!type) return null;
  const s = rtAuthSpec(type);
  return <span className={`rt-auth rt-${s.cls}`}>{s.t}</span>;
}

function RtStatus({ st }: { st: string | null }) {
  if (!st) return null;
  const cls = st === "ok" ? "ok" : st === "dead" || st === "revoked" ? "bad" : "warn";
  return <span className={`rt-st rt-${cls}`}>{st}</span>;
}

// routerview.js:100-102 — tier chip with the fixed per-tier hue.
function RtTierChip({ t, extra }: { t: string; extra?: ReactNode }) {
  return (
    <span className="rt-tier" style={{ "--h": rtHue(t) } as React.CSSProperties}>
      {t}
      {extra}
    </span>
  );
}

// routerview.js:105-119 — the turn's journey as one horizontal strip.
function FlowStrip({ tr }: { tr: NonNullable<RouterProfile["tier_router"]> }) {
  const cl = tr.classifier || {};
  const steps: [string, string, string][] = [
    ["💬", "You send a turn", "every user message"],
    [
      "🏷",
      "Classifier labels it",
      `“category level” · ${(cl.pool || []).length} models, ${cl.timeout_s || "?"}s budget`,
    ],
    ["🧭", "Matrix picks a tier", `default: ${tr.default_tier}`],
    ["⚙", "Tier pool runs it", "round-robin or priority"],
    ["↯", "Unhealthy? fall back, then escalate", `${tr.cooldown_s || "?"}s cooldown per model`],
    [
      "↩",
      tr.restore_primary ? "Primary restored" : "Stays on tier model",
      tr.restore_primary ? "router re-decides next turn" : "until a new decision",
    ],
  ];
  return (
    <div className="rt-strip">
      {steps.map(([ico, title, sub], k) => (
        <Fragment key={title}>
          {k ? (
            <span className="rt-arrow" aria-hidden="true">
              →
            </span>
          ) : null}
          <div className="rt-step">
            <span className="rt-step-ico" aria-hidden="true">
              {ico}
            </span>
            <b>{title}</b>
            <span className="muted">{sub}</span>
          </div>
        </Fragment>
      ))}
    </div>
  );
}

// routerview.js:123-167 — responsibility chart.
function Chart({ p }: { p: RouterProfile }) {
  const m = rtChart(p);
  if (!m) return null;
  const total = p.decisions?.total || 0;
  return (
    <>
      <div className="rt-org">
        <div className="rt-node rt-primary">
          <div className="rt-role">Primary · orchestrator</div>
          <RtModel e={m.primary} />
          <div className="rt-meta">
            {m.primaryEffort ? <>effort {m.primaryEffort} · </> : null}
            <RtAuthBadge type={m.primaryAuthType} />
          </div>
          <div className="rt-meta muted">Configured main model. {m.primaryNote}</div>
        </div>
        <div className="rt-vline" aria-hidden="true" />
        <div className="rt-node rt-classifier">
          <div className="rt-role">Tier classifier</div>
          <div className="rt-models">
            {m.classifierPool.map((e, i) => (
              <RtModel key={i} e={e} />
            ))}
          </div>
          <div className="rt-meta muted">
            Reads the last {m.classifierTurns || "?"} turns and answers “category level”. First
            healthy model wins.
          </div>
        </div>
        <div className="rt-vline" aria-hidden="true" />
      </div>
      <div className="rt-tiers">
        {m.cards.map((c) => (
          <div
            key={c.tier.name}
            className="rt-tcard"
            style={{ "--h": c.hue } as React.CSSProperties}
            data-tier={c.tier.name}
          >
            <div className="rt-thead">
              <RtTierChip t={c.tier.name} />
              <span className="rt-mode" title={c.modeTitle}>
                {c.modeLabel}
              </span>
              {c.isDefault ? (
                <span className="rt-default" title="used when the classifier gives no answer">
                  default
                </span>
              ) : null}
              <span className="rt-share" title={`${c.n} of ${total} decisions in the window`}>
                {c.n ? `${c.pct}%` : "0"}
              </span>
            </div>
            <div className="rt-bar">
              <i style={{ width: `${c.pct}%` }} />
            </div>
            <div className="rt-doc">{c.tier.doc}</div>
            <div className="rt-sub">Handles</div>
            <div className="rt-whys">
              {c.whys.length ? (
                c.whys.map((w, i) => (
                  <span key={i} className="rt-why">
                    {w.category} · {w.level}
                  </span>
                ))
              ) : (
                <span className="muted">no route lands here directly</span>
              )}
            </div>
            <div className="rt-sub">Pool ({c.pool.length})</div>
            <div className="rt-models">
              {c.pool.map((e, i) => (
                <RtModel key={i} e={e} hits={m.byModel} />
              ))}
            </div>
            <div className="rt-foot">
              {c.escalateTo ? (
                <span title="when every pool and fallback model is down">
                  escalates → <RtTierChip t={c.escalateTo} />
                </span>
              ) : (
                <span className="muted">top of ladder</span>
              )}
              {c.fallback.length ? (
                <details className="rt-fb">
                  <summary>{c.fallback.length} fallbacks</summary>
                  <div className="rt-models">
                    {c.fallback.map((e, i) => (
                      <RtModel key={i} e={e} hits={m.byModel} />
                    ))}
                  </div>
                </details>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

// routerview.js:170-184 — routing matrix.
function Matrix({ p, vocab }: { p: RouterProfile; vocab: RouterData["vocab"] }) {
  const m = rtMatrix(p, vocab || {});
  return (
    <table className="rt-matrix">
      <thead>
        <tr>
          <th />
          {m.levels.map((l) => (
            <th key={l.name} title={l.doc}>
              {l.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {m.rows.map((row) => (
          <tr key={row.category}>
            <th title={row.doc}>{row.category}</th>
            {row.cells.map((cell, i) => (
              <td key={i}>
                {cell.tier ? (
                  <RtTierChip
                    t={cell.tier}
                    extra={
                      cell.custom ? (
                        <sup title="overridden in this profile's config">*</sup>
                      ) : null
                    }
                  />
                ) : (
                  "—"
                )}
                {cell.n ? (
                  <span
                    className="rt-n"
                    title={`classifier said “${row.category} ${m.levels[i]?.name}” ${cell.n}× in the window`}
                  >
                    {cell.n}
                  </span>
                ) : null}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// routerview.js:187-199 — background workers.
function Workers({ p }: { p: RouterProfile }) {
  const rows = rtWorkers(p);
  if (!rows.length) return <div className="muted">No background tasks configured.</div>;
  return (
    <div className="rt-workers">
      {rows.map((row, i) => (
        <div key={i} className="rt-worker">
          <div className="rt-role">{row.label}</div>
          <RtModel e={row.e} />
          <div className="rt-meta">
            <RtAuthBadge type={row.authType} />
            {row.fallbacks ? <span className="muted"> +{row.fallbacks} fallbacks</span> : null}
          </div>
          <div className="rt-meta muted">{row.doc}</div>
        </div>
      ))}
    </div>
  );
}

// routerview.js:201-222 — providers & auth.
function AuthTable({ p }: { p: RouterProfile }) {
  const rows = rtAuthTable(p);
  if (!rows.length) return <div className="muted">No providers.</div>;
  return (
    <>
      <table className="rt-authtbl">
        <thead>
          <tr>
            <th>Provider</th>
            <th>Auth</th>
            <th>Credential</th>
            <th>Models</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.slot} data-slot={row.slot}>
              <td>
                <RtLogo prov={row.prov} size={20} /> <b>{row.slot}</b>
                {row.showProv ? <span className="muted"> {row.prov}</span> : null}
              </td>
              <td>
                <RtAuthBadge type={row.type} />
              </td>
              <td>
                {row.creds.length ? (
                  row.creds.map((c, i) => (
                    <div key={i} className="rt-cred">
                      <span className="rt-credlbl">{c.label}</span>
                      <span className="muted">
                        {c.kind} · {c.source}
                      </span>
                      <RtStatus st={c.status} />
                    </div>
                  ))
                ) : (
                  <span className="muted">{row.note}</span>
                )}
              </td>
              <td>{row.modelsCount}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="rt-note muted">
        Only the credential’s type, source and pool status are shown. Keys and tokens never leave
        the server; emails are masked.
      </div>
    </>
  );
}

// routerview.js:224-239 — decision log.
function Decisions({ p }: { p: RouterProfile }) {
  const d = rtDecisions(p);
  if (!d)
    return <div className="muted">No agent log found for this profile.</div>;
  return (
    <>
      <div className="rt-kpis">
        {d.kpis.map((k, i) => (
          <div key={i} className={`rt-kpi${k.bad && k.v ? " rt-kbad" : ""}`}>
            <b>{k.v}</b>
            <span>{k.l}</span>
          </div>
        ))}
      </div>
      {d.fails.length ? (
        <div className="rt-meta">
          Classifier failures:{" "}
          {d.fails.map((f, i) => (
            <span key={i} className="rt-why">
              {f.m} ×{f.n}
            </span>
          ))}
        </div>
      ) : null}
      {d.recent.length ? (
        <table className="rt-recent">
          <thead>
            <tr>
              <th>When</th>
              <th>Why</th>
              <th>Tier</th>
              <th>Model</th>
            </tr>
          </thead>
          <tbody>
            {d.recent.map((r, i) => (
              <tr key={i}>
                <td className="muted" title={new Date(r.ts * 1000).toLocaleString()}>
                  {r.ago}
                </td>
                <td>{r.reason}</td>
                <td>
                  <RtTierChip t={r.tier} />
                  {r.differs ? (
                    <>
                      {" → "}
                      <RtTierChip t={r.used} />
                    </>
                  ) : null}
                </td>
                <td>
                  <RtModel e={{ model: r.model, provider: r.prov, prov: r.prov }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="muted">No routing decisions in the last {d.windowDays} days.</div>
      )}
    </>
  );
}

// routerview.js:327-331 — disabled-router fallback: the model chain.
function ChainCard({ p, tr }: { p: RouterProfile; tr: RouterProfile["tier_router"] }) {
  const hops = rtChain(p);
  return (
    <Card
      id="chain"
      title="Model chain"
      sub={tr ? "tier router configured but disabled" : "no tier router in this profile"}
      body={
        <div className="rt-chain">
          {hops.map((hop) => (
            <Fragment key={hop.i}>
              {hop.i ? (
                <span className="rt-arrow" aria-hidden="true">
                  ↓
                </span>
              ) : null}
              <div className="rt-hop">
                <span className="rt-role">{hop.label}</span>
                <RtModel e={hop.e} />
                <RtAuthBadge type={hop.authType} />
              </div>
            </Fragment>
          ))}
        </div>
      }
    />
  );
}

// routerview.js:309-321 — card + section shells.
function Card({
  id,
  title,
  sub,
  body,
}: {
  id: string;
  title: string;
  sub?: string;
  body: ReactNode;
}) {
  return (
    <details className="card rt-card" data-rtopen={id}>
      <summary className="lbl">
        {title}
        {sub ? <span className="muted rt-lblsub">{sub}</span> : null}
      </summary>
      <div className="rt-cbody">{body}</div>
    </details>
  );
}

function Section({
  name,
  p,
  vocab,
  page,
  compact,
}: {
  name: string;
  p: RouterProfile;
  vocab: RouterData["vocab"];
  page: string;
  compact: boolean;
}) {
  const tr = p.tier_router;
  const on = Boolean(tr && tr.enabled);
  const dw = p.decisions?.window_days || 7;
  const buildBody = () => {
    switch (page) {
      case "overview":
        return on ? (
          <>
            <Card id="flow" title="How a turn is routed" body={<FlowStrip tr={tr!} />} />
            <Card
              id="chart"
              title="Model responsibility chart"
              sub={`share = router decisions, last ${dw} days`}
              body={<Chart p={p} />}
            />
          </>
        ) : (
          <ChainCard p={p} tr={tr ?? null} />
        );
      case "matrix":
        return on ? (
          <Card
            id="matrix"
            title="Routing matrix"
            sub="category × level → tier"
            body={<Matrix p={p} vocab={vocab} />}
          />
        ) : (
          <ChainCard p={p} tr={tr ?? null} />
        );
      case "decisions":
        return on ? (
          <Card
            id="decisions"
            title="Routing decisions"
            sub={`from the agent log, last ${dw} days`}
            body={<Decisions p={p} />}
          />
        ) : (
          <ChainCard p={p} tr={tr ?? null} />
        );
      case "workers":
        return (
          <Card id="workers" title="Background workers" sub="auxiliary tasks, subagents, MoA" body={<Workers p={p} />} />
        );
      case "providers":
        return (
          <Card id="auth" title="Providers & auth" sub="how each provider slot authenticates" body={<AuthTable p={p} />} />
        );
      default:
        return null;
    }
  };
  // routerview.js:351-354 — compact rows show the exception and a preview.
  const chip =
    on && compact ? null : (
      <span className={`rt-auth ${on ? "rt-ok" : "rt-mute"}`}>{on ? "router on" : "router off"}</span>
    );
  const pm = p.primary?.model;
  const preview = on
    ? `${tr!.tiers.length} tiers · default ${tr!.default_tier}`
    : compact && pm
      ? `primary ${pm}`
      : "";
  return (
    <details
      className={`rt-profile${compact ? " rt-compact" : ""}`}
      data-profile={name}
      data-rtfold={`${name}|*`}
      open={!compact}
    >
      <summary className="rt-phead">
        <h2>{name}</h2>
        {chip}
        {preview ? <span className="muted">{preview}</span> : null}
        <span className="rt-foldall">
          <button type="button" data-rtall="open">
            expand all
          </button>
          <button type="button" data-rtall="close">
            collapse all
          </button>
        </span>
      </summary>
      {buildBody()}
    </details>
  );
}

// routerview.js:376-428 — the view shell. Legacy fold/open persistence keys
// are wired in <RouterClient/>; server render uses the legacy defaults
// (profiles open, cards closed, selected sub-page from ?page=).
export default function RouterView({
  data,
  page,
  q,
  profile,
}: {
  data: RouterData;
  page?: string;
  q?: string;
  profile?: string;
}) {
  const all = data.profiles || {};
  const vocab = data.vocab || {};
  const every = Object.keys(all).sort();
  // routerview.js:366,385 — the global profile picker scopes the tab:
  // a picked profile shows just that one, otherwise every profile stacks.
  const names = profile && all[profile] ? [profile] : every;
  if (!names.length)
    return (
      <section className="view">
        <p className="empty-state">
          No router data — run <code>llm-telemetry router</code>.
        </p>
      </section>
    );
  const cur = rtPageGet(page);
  const compact = names.length > RT_COMPACT_AT;
  const search = q?.trim().toLowerCase() || "";
  const shown = search
    ? names.filter((n) => n.toLowerCase().includes(search))
    : names;
  return (
    <section className="view">
      <nav className="rt-pages" aria-label="Router pages">
        {RT_PAGES.map((pg) => (
          <Link
            key={pg.id}
            href={pg.id === "overview" ? "/router" : `/router?page=${pg.id}`}
            title={pg.tip}
            aria-current={pg.id === cur ? "page" : undefined}
            className={`rt-page${pg.id === cur ? " rt-page-on" : ""}`}
          >
            {pg.label}
          </Link>
        ))}
      </nav>
      {compact ? (
        <div className="rt-tools">
          <input
            type="search"
            className="rt-find"
            aria-label="Filter profiles"
            placeholder={`Filter ${names.length} profiles`}
            defaultValue={q || ""}
          />
          <span className="muted rt-count" aria-live="polite">
            {search ? `${shown.length} of ${names.length} profiles` : `${names.length} profiles`}
          </span>
        </div>
      ) : null}
      {shown.map((n) => (
        <Section key={n} name={n} p={all[n]} vocab={vocab} page={cur} compact={compact} />
      ))}
    </section>
  );
}

