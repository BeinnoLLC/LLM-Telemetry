// T-24: the Quota view's presentational parts, ported from quotaview.js
// function for function (line refs in comments are the legacy's) — but as JSX
// components, not HTML string builders: the legacy page assembled innerHTML
// strings with esc()/escA() sprinkled through them; React escapes text at the
// boundary, so the builders go away and the escapes with them. The pure
// derivations (levels, expiry, origin, ranks) stay in lib/quota/derive.ts.
// Every threshold carries over unchanged so the numbers stay byte-identical
// with the Python dashboard.
import { ProvMark } from "@/lib/home-board/rt-mark";
import {
  qvAcctExpiry,
  qvAcctLevel,
  qvAcctOrigin,
  qvAcctState,
  qvAcctWhy,
  qvAttention,
  qvCalls,
  qvIsFree,
  qvLevel,
  qvPct,
  rtAgo,
} from "@/lib/quota/derive";
import type {
  QuotaAccount,
  QuotaData,
  QuotaProfile,
  QuotaProvider,
} from "@/lib/quota/types";

// quotaview.js:82-87
export function QvBar({ pct, attention }: { pct: number | null; attention: number | null }) {
  const lvl = qvLevel(pct, attention);
  const w = pct === null ? 0 : Math.max(0, Math.min(100, pct));
  return (
    <span className="qv-track" role="img" aria-label={pct === null ? "no reading" : `${pct}% used`}>
      <i className={`qv-fill qv-${lvl}`} style={{ width: `${w}%` }} />
    </span>
  );
}

// quotaview.js:90-103 — one usage window: name, bar, and when it refills.
export function QvWindow({ w, attention }: { w: { label?: string; used_percent?: number | null; reset_at?: string | null }; attention: number | null }) {
  const pct = qvPct(w.used_percent);
  const lvl = qvLevel(pct, attention);
  return (
    <div className="qv-win" data-level={lvl} title={w.reset_at ? `resets ${w.reset_at}` : undefined}>
      <span className="qv-wname">{w.label || "window"}</span>
      <span className={`qv-pct qv-${lvl}`}>{pct === null ? "—" : `${pct}%`}</span>
      <QvBar pct={pct} attention={attention} />
      {w.reset_at ? (
        <span className="muted qv-reset" title={w.reset_at}>
          resets {w.reset_at}
        </span>
      ) : null}
    </div>
  );
}

// quotaview.js:161-169 — how the key got here, in words not field names.
export function QvAcctUsage({ a, attention }: { a?: QuotaAccount | null; attention?: number | null }) {
  const wins = a?.usage || [];
  if (!wins.length) return null;
  const att = attention ?? null;
  return (
    <span className="qv-auchips">
      {wins.map((w, i) => {
        const pct = qvPct(w.used_percent);
        const lvl = qvLevel(pct, att);
        return (
          <span key={i} className={`qv-achip qv-${lvl}`}>
            {w.label} {pct === null ? "—" : `${pct}%`}
          </span>
        );
      })}
    </span>
  );
}

// quotaview.js:192-215 — one key, worst-first in its pool.
export function QvAccount({ a, i, showIdx, attention }: { a: QuotaAccount; i: number; showIdx: boolean; attention: number | null }) {
  const lvl = qvAcctLevel(a);
  const why = qvAcctWhy(a);
  const exp = qvAcctExpiry(a.expires_at_ms);
  const origin = qvAcctOrigin(a);
  const bits: string[] = [];
  if (a.request_count !== null && a.request_count !== undefined && a.request_count !== "") {
    bits.push(`${a.request_count} call${Number(a.request_count) === 1 ? "" : "s"}`);
  }
  if (origin) bits.push(origin);
  if (exp) bits.push(exp);
  const models = (a.models || []).filter(Boolean);
  return (
    <div className="qv-acct" data-level={lvl} data-inuse={a.in_use ? "1" : "0"}>
      <div className="qv-acctop">
        <span className="qv-adot" aria-hidden="true" />
        {showIdx ? <span className="qv-aidx">#{i + 1}</span> : null}
        <b className="qv-aname">{a.label || a.id || "key"}</b>
        <span className={`qv-astat qv-${lvl}`}>{qvAcctState(a)}</span>
        {bits.length ? <span className="qv-abits">{bits.join(" · ")}</span> : null}
        <QvAcctUsage a={a} attention={attention} />
      </div>
      {why ? <div className="qv-why" title={why}>{why}</div> : null}
      {models.length ? (
        <div className="qv-amodels" title={models.join(", ")}>
          cooling: {models.join(", ")}
        </div>
      ) : null}
    </div>
  );
}

// quotaview.js:220-244 — the keys of one provider, worst first.
export function QvAccounts({ prov, attention }: { prov?: QuotaProvider | null; attention: number | null }) {
  const accts = prov?.accounts || [];
  if (!accts.length) return null;
  const rank: Record<string, number> = { dead: 0, exhausted: 1, ok: 2 };
  const order = [...accts].sort(
    (a, b) =>
      (a.status !== undefined && rank[a.status] === undefined ? 3 : rank[String(a.status)] ?? 3) -
      (b.status !== undefined && rank[b.status] === undefined ? 3 : rank[String(b.status)] ?? 3),
  );
  const dupLabel = new Map<string, number>();
  for (const a of accts) {
    const k = a.label || a.id || "key";
    dupLabel.set(k, (dupLabel.get(k) || 0) + 1);
  }
  const needsIdx = [...dupLabel.values()].some((n) => n > 1);
  const ordinal = new Map(accts.map((a, i) => [a, i] as const));
  const spent = accts.filter((a) => a.status === "exhausted" || a.status === "dead").length;
  return (
    <div className="qv-accts">
      <div className="qv-keysum">
        {accts.length} key{accts.length === 1 ? "" : "s"}
        {spent ? (
          <>
            {" · "}
            <b>{spent} spent</b>
          </>
        ) : null}
      </div>
      {order.map((a) => (
        <QvAccount key={ordinal.get(a) ?? 0} a={a} i={ordinal.get(a) ?? 0} showIdx={needsIdx} attention={attention} />
      ))}
    </div>
  );
}

// quotaview.js:248-255 — one account balance, amounts printed verbatim.
export function QvBalance({ b }: { b?: { total_balance?: string | null; granted_balance?: string | null; topped_up_balance?: string | null; currency?: string | null } | null }) {
  if (!b) return null;
  const parts: Array<[string, string]> = (
    [
      ["total", b.total_balance],
      ["granted", b.granted_balance],
      ["topped up", b.topped_up_balance],
    ] as Array<[string, string | null | undefined]>
  ).filter(([, v]) => v !== null && v !== undefined && v !== "") as Array<[string, string]>;
  if (!parts.length) return null;
  return (
    <div className="qv-bal">
      {b.currency ? <span className="qv-cur">{b.currency}</span> : null}
      {parts.map(([l, v]) => (
        <span key={l} className="qv-amt">
          <b>{v}</b> <span className="muted">{l}</span>
        </span>
      ))}
    </div>
  );
}

// quotaview.js:258-272 — the one-line answer for a provider.
export function QvHead({ pid, prov, attention }: { pid: string; prov: QuotaProvider; attention: number | null }) {
  const worst = qvPct(prov.max_used_percent);
  const lvl = prov.attention ? "bad" : qvLevel(worst, attention);
  const calls = qvCalls(prov.api_calls_available);
  return (
    <div className="qv-head">
      <ProvMark prov={pid} size={22} />
      <div className="qv-ident">
        <b className="qv-name">{prov.label || pid}</b>
        <span className="qv-meta">
          {prov.plan ? <span className="qv-plan">{prov.plan}</span> : null}
          {qvIsFree(prov) ? (
            <span className="qv-free" title="no-cost plan">
              free
            </span>
          ) : null}
          <span className={`rt-st rt-${calls.cls}`}>{calls.t}</span>
        </span>
      </div>
      <span className={`qv-pct qv-${lvl}`}>{worst === null ? "no reading" : `${worst}% max`}</span>
      {prov.unavailable_reason ? (
        <span className="qv-why" title={prov.unavailable_reason}>
          {prov.unavailable_reason}
        </span>
      ) : null}
    </div>
  );
}

// quotaview.js:276-308 — every provider of one profile, worst first.
export function QvProviders({ pdata, attention }: { pdata: QuotaProfile | null | undefined; attention: number | null }) {
  const rows = Object.entries(pdata?.providers || {});
  if (!rows.length) {
    if (pdata?.note) {
      return (
        <div className="muted">
          No quota data ({pdata.note}) — the Hermes quota plugin has not cached
          this profile yet. Run the plugin under this profile once to cache its
          headroom.
        </div>
      );
    }
    return <div className="muted">No providers in this profile yet.</div>;
  }
  rows.sort((a, b) => {
    const wa = qvPct(a[1].max_used_percent);
    const wb = qvPct(b[1].max_used_percent);
    return (wb === null ? -1 : wb) - (wa === null ? -1 : wa);
  });
  return (
    <div className="qv-grid">
      {rows.map(([pid, prov]) => {
        const wins = (prov.windows || []).length
          ? (prov.windows || []).map((w, i) => <QvWindow key={i} w={w} attention={attention} />)
          : <div className="muted qv-wins-none">No usage windows reported.</div>;
        return (
          <div key={pid} className={`qv-prov${prov.attention ? " qv-near" : ""}`} data-provider={pid}>
            <QvHead pid={pid} prov={prov} attention={attention} />
            <div className="qv-wins">{wins}</div>
            <QvAccounts prov={prov} attention={attention} />
          </div>
        );
      })}
    </div>
  );
}

// quotaview.js:310-316 — the balances sub-page body.
export function QvBalances({ pdata }: { pdata: QuotaProfile | null | undefined }) {
  const rows = Object.entries(pdata?.providers || {}).filter(
    ([, prov]) => (prov.balances || []).length,
  );
  if (!rows.length)
    return <div className="muted">No provider reports an account balance.</div>;
  return (
    <>
      {rows.map(([pid, prov]) => (
        <div key={pid} className="qv-balrow">
          <b>{prov.label || pid}</b>
          {(prov.balances || []).map((b, i) => (
            <QvBalance key={i} b={b} />
          ))}
        </div>
      ))}
    </>
  );
}

// quotaview.js:318-329 — the notes sub-page body, secrets already scrubbed.
export function QvNotes({ pdata }: { pdata: QuotaProfile | null | undefined }) {
  const out = Object.entries(pdata?.providers || {})
    .map(([pid, prov]) => {
      const lines = prov.details || [];
      if (!lines.length && !prov.unavailable_reason) return null;
      return (
        <div key={pid} className="qv-note">
          <b>{prov.label || pid}</b>
          {prov.unavailable_reason ? <div className="qv-why">{prov.unavailable_reason}</div> : null}
          {lines.map((d, i) => (
            <div key={i} className="qv-detail">
              {d}
            </div>
          ))}
        </div>
      );
    })
    .filter(Boolean);
  const head = (
    <div className="rt-note muted">
      Free text is reproduced as the provider sent it, after credential-shaped
      substrings were replaced with [REDACTED] on the server. Keys and tokens
      never reach this page.
    </div>
  );
  return (
    <>
      {head}
      {out.length ? out : <div className="muted">No provider notes.</div>}
    </>
  );
}

// quotaview.js:363-377 — the profile at a glance KPI strip.
export function QvKpis({ pdata }: { pdata: QuotaProfile | null | undefined }) {
  const provs = Object.values(pdata?.providers || {});
  if (!provs.length) return null;
  const avail = provs.filter((p) => !p.unavailable_reason).length;
  const near = provs.filter((p) => p.attention).length;
  const keys = provs.flatMap((p) => p.accounts || []);
  const usable = keys.filter((a) => a.status === "ok").length;
  const tile = (v: string | number, l: string, cls?: string) => (
    <div key={l} className={`qv-kpi${cls ? ` ${cls}` : ""}`}>
      <b className="qv-kv">{v}</b>
      <span>{l}</span>
    </div>
  );
  return (
    <div className="qv-kpis">
      {tile(provs.length, provs.length === 1 ? "provider" : "providers")}
      {tile(`${avail}/${provs.length}`, "available", avail < provs.length ? "qv-kpi-warn" : "")}
      {tile(near, "near limit", near ? "qv-kpi-bad" : "qv-kpi-ok")}
      {keys.length
        ? tile(`${usable}/${keys.length}`, "keys usable", usable < keys.length ? "qv-kpi-warn" : "")
        : null}
    </div>
  );
}

// quotaview.js:449-470 — fleet overview, derived from the provider rows only.
export function QvFleet({ data }: { data: QuotaData }) {
  const all = data.profiles || {};
  const names = Object.keys(all).sort();
  const provs: QuotaProvider[] = [];
  for (const n of names) provs.push(...Object.values((all[n] || {}).providers || {}));
  if (!provs.length) return null;
  const avail = provs.filter((p) => !p.unavailable_reason).length;
  const near = provs.filter((p) => p.attention).length;
  const SPENT = ["exhausted", "dead"];
  const keys = provs.flatMap((p) => p.accounts || []);
  const usable = keys.filter((a) => !SPENT.includes(String(a.status))).length;
  const tile = (v: string | number, l: string, cls?: string) => (
    <div key={l} className={`qv-fkpi${cls ? ` ${cls}` : ""}`}>
      <b className="qv-kv">{v}</b>
      <span>{l}</span>
    </div>
  );
  return (
    <div className="qv-fleet">
      {tile(provs.length, "providers")}
      {tile(`${avail}/${provs.length}`, "with figures", avail < provs.length ? "qv-kpi-warn" : "")}
      {tile(near, "near limit", near ? "qv-kpi-bad" : "qv-kpi-ok")}
      {keys.length
        ? tile(`${usable}/${keys.length}`, "keys usable", usable < keys.length ? "qv-kpi-warn" : "")
        : null}
    </div>
  );
}

// quotaview.js:477-488 — one explainer card for every uncached profile.
export function QvUncached({ data }: { data: QuotaData }) {
  const all = data.profiles || {};
  const empty = Object.keys(all)
    .sort()
    .filter((n) => !Object.keys((all[n] || {}).providers || {}).length);
  if (!empty.length) return null;
  const note = (all[empty[0]] || {}).note || "no-quota-cache";
  return (
    <div className="card rt-card qv-uncached">
      <b className="lbl">No quota data ({note})</b>
      <div className="muted rt-cbody">
        The Hermes quota plugin has not cached {empty.length === 1 ? "profile" : "profiles"}{" "}
        {empty.join(", ")}. It stores one cache per profile home, so a profile
        only shows up here after Hermes has run under it with the quota plugin
        installed.
      </div>
    </div>
  );
}

// quotaview.js:381-417 — one profile section: folding header + current card.
export function QvSection({
  name,
  pdata,
  page,
  data,
  folded,
}: {
  name: string;
  pdata: QuotaProfile;
  page: string;
  data: QuotaData;
  folded: Set<string>;
}) {
  const attention = qvAttention(data);
  const cardBody =
    page === "balances" ? (
      <QvBalances pdata={pdata} />
    ) : page === "notes" ? (
      <QvNotes pdata={pdata} />
    ) : (
      <QvProviders pdata={pdata} attention={attention} />
    );
  const card = (id: string, title: string, sub: string, body: React.ReactNode, key_: string) => {
    return (
      <details key={key_} className="card rt-card" data-qvfold={key_} open={!folded.has(key_)}>
        <summary className="lbl">
          {title}
          {sub ? <span className="muted rt-lblsub"> {sub}</span> : null}
        </summary>
        <div className="rt-cbody">{body}</div>
      </details>
    );
  };
  const body =
    page === "balances"
      ? card("balances", "Account balances", "credit the provider reports", cardBody, `${name}|balances`)
      : page === "notes"
        ? card("notes", "Provider notes", "as sent, after scrubbing", cardBody, `${name}|notes`)
        : card("headroom", "Provider headroom", "share of each usage window consumed, worst first", cardBody, `${name}|headroom`);
  const provs = Object.values(pdata.providers || {});
  const n = provs.length;
  const near = provs.filter((p) => p.attention).length;
  const badge = near ? (
    <span className="rt-auth rt-warn">{near} near limit</span>
  ) : n ? (
    <span className="rt-auth rt-ok">all clear</span>
  ) : (
    <span className="rt-auth rt-mute">no figures</span>
  );
  const pkey = `${name}|*`;
  return (
    <details className="rt-profile" data-profile={name} data-qvfold={pkey} open={!folded.has(pkey)}>
      <summary className="rt-phead">
        <h2>{name}</h2>
        {badge}
        <span className="muted">
          {n ? `${n} provider${n === 1 ? "" : "s"}` : "no providers cached"}
          {attention === null ? " · threshold unknown" : ""}
          {pdata.cache_fetched_at
            ? ` · cached ${rtAgo(Date.parse(pdata.cache_fetched_at) / 1000)}`
            : ""}
        </span>
        <span className="rt-foldall">
          <button type="button" data-qvall="open">
            expand all
          </button>
          <button type="button" data-qvall="close">
            collapse all
          </button>
        </span>
      </summary>
      <QvKpis pdata={pdata} />
      {body}
    </details>
  );
}
