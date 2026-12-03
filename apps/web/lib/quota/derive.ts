// T-24: derivation for the Quota view, ported from quotaview.js function for
// function (line refs in comments are the legacy's). Pure functions; every
// legacy threshold carries over unchanged so the numbers stay byte-identical
// with the Python dashboard. The Life-view helpers (qvStat/renderLifeQuota)
// are out of T-24's page scope and stay unported.
import { ROUTER_SVG, rtLogoSpec } from "@/lib/router/derive";
import type {
  QuotaAccount,
  QuotaData,
  QuotaProfile,
  QuotaProvider,
} from "./types";

// One question per sub-page, as on the Router tab (quotaview.js:29-33).
export const QV_PAGES: Array<[string, string, string]> = [
  ["headroom", "Headroom", "Where each provider stands, worst first"],
  ["balances", "Balances", "Account credit reported by the provider"],
  ["notes", "Notes", "Provider messages, with secrets scrubbed"],
];

// palette.js esc/escA — text/attribute escaping identical to the legacy.
export function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
export const escA = esc;

// routerview.js:94-99 — relative time with the "just now" clamp.
export function rtAgo(ts: number | null | undefined): string {
  if (!ts) return "";
  const s = Math.max(0, Date.now() / 1000 - ts);
  return s < 90
    ? "just now"
    : s < 5400
      ? `${Math.round(s / 60)}m ago`
      : s < 172800
        ? `${Math.round(s / 3600)}h ago`
        : `${Math.round(s / 86400)}d ago`;
}

// routerview.js:57-65 — the provider mark, reusing the shared RT_SVG table so
// the two tabs can never disagree about what a provider looks like.
export function rtLogo(prov: string | null | undefined, size?: number): string {
  const s = rtLogoSpec(prov);
  const px = size || 18;
  const d = s.svg ? ROUTER_SVG[s.svg] : undefined;
  const mark = d
    ? `<svg class="rt-logo-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`
    : `<span class="rt-mono">${esc(s.mono)}</span>`;
  return `<span class="rt-logo" title="${escA(s.name)}" role="img" aria-label="${escA(s.name)}" style="--c:var(${s.c});--px:${px}px">${mark}</span>`;
}

// The attention threshold is owned by the collector and shipped in the
// payload, so it is read, never restated (quotaview.js:35-42).
export function qvAttention(data?: QuotaData | null): number | null {
  const n = Number(data?.attention_percent);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// quotaview.js:50-56 — a window's fill level, precision-safe.
export function qvPct(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  const r = Math.round(n * 100) / 100;
  return r === n ? n : r;
}

// quotaview.js:60-65 — ok < 60 <= warn < attention <= bad. A missing level is
// 'mute', not 'ok': "we don't know" must never read as "plenty left".
export type QvLevel = "ok" | "warn" | "bad" | "mute";
export function qvLevel(
  pct: number | null,
  attention: number | null,
): QvLevel {
  if (pct === null) return "mute";
  if (attention === null || !Number.isFinite(attention)) return "warn";
  if (pct >= attention) return "bad";
  return pct >= Math.min(60, attention) ? "warn" : "ok";
}

// quotaview.js:68-71 — whether the provider can actually be called right now.
export function qvCalls(v: boolean | null | undefined): {
  t: string;
  cls: "ok" | "bad" | "mute";
} {
  if (v === null || v === undefined) return { t: "not reported", cls: "mute" };
  return v ? { t: "callable", cls: "ok" } : { t: "exhausted", cls: "bad" };
}

// quotaview.js:75-77 — a plan that costs nothing, so the badge can say so.
export function qvIsFree(prov?: QuotaProvider | null): boolean {
  return /(^|[^a-z])free($|[^a-z])/i.test(`${prov?.plan || ""} ${prov?.label || ""}`);
}

// quotaview.js:82-87 — a metered bar; both elements are display:block spans.
export function qvBar(pct: number | null, attention: number | null): string {
  const lvl = qvLevel(pct, attention);
  const w = pct === null ? 0 : Math.max(0, Math.min(100, pct));
  return `<span class="qv-track" role="img" aria-label="${escA(pct === null ? "no reading" : `${pct}% used`)}">` +
    `<i class="qv-fill qv-${lvl}" style="width:${w}%"></i></span>`;
}

// quotaview.js:90-103 — one usage window: name, bar, and when it refills.
export function qvWindow(w: { label?: string; used_percent?: number | null; reset_at?: string | null }, attention: number | null): string {
  const pct = qvPct(w.used_percent);
  const lvl = qvLevel(pct, attention);
  const reset = w.reset_at
    ? `<span class="muted qv-reset" title="${escA(w.reset_at)}">resets ${esc(w.reset_at)}</span>`
    : "";
  const rowTip = w.reset_at ? ` title="resets ${escA(w.reset_at)}"` : "";
  return `<div class="qv-win" data-level="${lvl}"${rowTip}>` +
    `<span class="qv-wname">${esc(w.label || "window")}</span>` +
    `<span class="qv-pct qv-${lvl}">${pct === null ? "—" : `${pct}%`}</span>` +
    qvBar(pct, attention) + reset + "</div>";
}

// quotaview.js:120-125 — a key's verdict, on the same scale as a window.
export function qvAcctLevel(a?: QuotaAccount | null): QvLevel {
  const s = a?.status;
  if (s === "dead") return "bad";
  if (s === "exhausted") return "warn";
  return s === "ok" ? "ok" : "mute";
}

// quotaview.js:129-134 — what the row says about state.
export function qvAcctState(a?: QuotaAccount | null): string {
  if (a?.status === "ok") return a.in_use ? "in use" : "standby";
  if (a?.status === "exhausted") return "exhausted";
  if (a?.status === "dead") return "needs re-login";
  return "not reported";
}

// quotaview.js:138-142 — why a key stopped, pool's words over the HTTP code.
export function qvAcctWhy(a?: QuotaAccount | null): string {
  const why = a?.failure_reason || a?.last_error_reason || "";
  if (why) return String(why);
  return a?.last_error_code ? `HTTP ${a.last_error_code}` : "";
}

// quotaview.js:147-154 — an expiry as a duration the reader can act on.
// rtAgo() clamps a future timestamp to "just now", the opposite of true for a
// token that has not expired yet, so it is deliberately not reused.
export function qvAcctExpiry(ms: string | number | null | undefined): string {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return "";
  const s = n / 1000 - Date.now() / 1000;
  const left =
    s < 0
      ? "expired"
      : s < 3600
        ? `${Math.max(1, Math.round(s / 60))}m`
        : s < 172800
          ? `${Math.round(s / 3600)}h`
          : `${Math.round(s / 86400)}d`;
  return s < 0 ? left : `expires in ${left}`;
}

// quotaview.js:161-169 — how the key got here, in words not field names.
export function qvAcctOrigin(a?: QuotaAccount | null): string {
  const words: Record<string, string> = {
    api_key: "API key",
    oauth: "OAuth",
    token: "token",
    env: "environment",
    environment: "environment",
    file: "auth file",
    vault: "vault",
    keychain: "keychain",
  };
  const raw = String(a?.source || a?.auth_type || "").trim();
  if (!raw) return "";
  const key = raw.split(/[:/]/).pop()?.toLowerCase() || "";
  return words[key] || words[raw.toLowerCase()] || "";
}

// quotaview.js:176-184 — a key's own usage windows, one dense line of chips.
export function qvAcctUsage(a?: QuotaAccount | null, attention?: number | null): string {
  const wins = a?.usage || [];
  if (!wins.length) return "";
  const att = attention ?? null;
  return `<span class="qv-auchips">` + wins
    .map((w) => {
      const pct = qvPct(w.used_percent);
      const lvl = qvLevel(pct, att);
      return `<span class="qv-achip qv-${lvl}">${esc(w.label)} ${pct === null ? "—" : pct + "%"}</span>`;
    })
    .join("") + "</span>";
}

// quotaview.js:192-215 — one key, worst-first in its pool.
export function qvAccount(
  a: QuotaAccount,
  i: number,
  showIdx: boolean,
  attention: number | null,
): string {
  const lvl = qvAcctLevel(a);
  const why = qvAcctWhy(a);
  const exp = qvAcctExpiry(a.expires_at_ms);
  const origin = qvAcctOrigin(a);
  const bits: string[] = [];
  if (a.request_count !== null && a.request_count !== undefined && a.request_count !== "") {
    bits.push(`${esc(a.request_count)} call${Number(a.request_count) === 1 ? "" : "s"}`);
  }
  if (origin) bits.push(esc(origin));
  if (exp) bits.push(esc(exp));
  const models = (a.models || []).filter(Boolean);
  const cooling = models.length
    ? `<div class="qv-amodels" title="${escA(models.join(", "))}">cooling: ${esc(models.join(", "))}</div>`
    : "";
  const whyEl = why ? `<div class="qv-why" title="${escA(why)}">${esc(why)}</div>` : "";
  return `<div class="qv-acct" data-level="${lvl}" data-inuse="${a.in_use ? "1" : "0"}">` +
    `<div class="qv-acctop"><span class="qv-adot" aria-hidden="true"></span>` +
    (showIdx ? `<span class="qv-aidx">#${i + 1}</span>` : "") +
    `<b class="qv-aname">${esc(a.label || a.id || "key")}</b>` +
    `<span class="qv-astat qv-${lvl}">${esc(qvAcctState(a))}</span>` +
    (bits.length ? `<span class="qv-abits">${bits.join(" · ")}</span>` : "") +
    qvAcctUsage(a, attention) + "</div>" +
    whyEl + cooling + "</div>";
}

// quotaview.js:220-244 — the keys of one provider, worst first.
export function qvAccounts(prov?: QuotaProvider | null, attention: number | null = null): string {
  const accts = prov?.accounts || [];
  if (!accts.length) return "";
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
  const head = `<div class="qv-keysum">${accts.length} key${accts.length === 1 ? "" : "s"}` +
    (spent ? ` · <b>${spent} spent</b>` : "") + "</div>";
  return `<div class="qv-accts">${head}${order.map((a) => qvAccount(a, ordinal.get(a) ?? 0, needsIdx, attention)).join("")}</div>`;
}

// quotaview.js:248-255 — one account balance, amounts printed verbatim.
export function qvBalance(
  b?: { total_balance?: string | null; granted_balance?: string | null; topped_up_balance?: string | null; currency?: string | null } | null,
): string {
  if (!b) return "";
  const parts: Array<[string, string]> = (
    [
      ["total", b.total_balance],
      ["granted", b.granted_balance],
      ["topped up", b.topped_up_balance],
    ] as Array<[string, string | null | undefined]>
  ).filter(([, v]) => v !== null && v !== undefined && v !== "") as Array<[string, string]>;
  const unit = b.currency ? `<span class="qv-cur">${esc(b.currency)}</span>` : "";
  if (!parts.length) return "";
  return `<div class="qv-bal">${unit}${parts
    .map(([l, v]) => `<span class="qv-amt"><b>${esc(v)}</b> <span class="muted">${esc(l)}</span></span>`)
    .join("")}</div>`;
}

// quotaview.js:258-272 — the one-line answer for a provider.
export function qvHead(pid: string, prov: QuotaProvider, attention: number | null): string {
  const worst = qvPct(prov.max_used_percent);
  const lvl = prov.attention ? "bad" : qvLevel(worst, attention);
  const calls = qvCalls(prov.api_calls_available);
  const why = prov.unavailable_reason
    ? `<span class="qv-why" title="${escA(prov.unavailable_reason)}">${esc(prov.unavailable_reason)}</span>`
    : "";
  return `<div class="qv-head">${rtLogo(pid, 22)}` +
    `<div class="qv-ident"><b class="qv-name">${esc(prov.label || pid)}</b>` +
    `<span class="qv-meta">` +
    (prov.plan ? `<span class="qv-plan">${esc(prov.plan)}</span>` : "") +
    (qvIsFree(prov) ? `<span class="qv-free" title="no-cost plan">free</span>` : "") +
    `<span class="rt-st rt-${calls.cls}">${esc(calls.t)}</span></span></div>` +
    `<span class="qv-pct qv-${lvl}">${worst === null ? "no reading" : `${worst}% max`}</span>` + why + "</div>";
}

// quotaview.js:276-308 — every provider of one profile, worst first.
export function qvProviders(pdata: QuotaProfile | null | undefined, attention: number | null): string {
  const rows = Object.entries(pdata?.providers || {});
  if (!rows.length) {
    if (pdata?.note) {
      return `<div class="muted">No quota data (${esc(pdata.note)}) — ` +
        "the Hermes quota plugin has not cached this profile yet. Run the plugin " +
        "under this profile once to cache its headroom.</div>";
    }
    return "<div class=\"muted\">No providers in this profile yet.</div>";
  }
  rows.sort((a, b) => {
    const wa = qvPct(a[1].max_used_percent);
    const wb = qvPct(b[1].max_used_percent);
    return (wb === null ? -1 : wb) - (wa === null ? -1 : wa);
  });
  return `<div class="qv-grid">` + rows.map(([pid, prov]) => {
    const wins =
      (prov.windows || []).map((w) => qvWindow(w, attention)).join("") ||
      "<div class=\"muted qv-wins-none\">No usage windows reported.</div>";
    return `<div class="qv-prov${prov.attention ? " qv-near" : ""}" data-provider="${escA(pid)}">` +
      qvHead(pid, prov, attention) + `<div class="qv-wins">${wins}</div>` + qvAccounts(prov, attention) + "</div>";
  }).join("") + "</div>";
}

// quotaview.js:310-316 — the balances sub-page body.
export function qvBalances(pdata: QuotaProfile | null | undefined): string {
  const rows = Object.entries(pdata?.providers || {}).filter(
    ([, prov]) => (prov.balances || []).length,
  );
  if (!rows.length) return "<div class=\"muted\">No provider reports an account balance.</div>";
  return rows
    .map(
      ([pid, prov]) =>
        `<div class="qv-balrow"><b>${esc(prov.label || pid)}</b>` + (prov.balances || []).map(qvBalance).join("") + "</div>",
    )
    .join("");
}

// quotaview.js:318-329 — the notes sub-page body, secrets already scrubbed.
export function qvNotes(pdata: QuotaProfile | null | undefined): string {
  const out = Object.entries(pdata?.providers || {})
    .map(([pid, prov]) => {
      const lines = prov.details || [];
      if (!lines.length && !prov.unavailable_reason) return "";
      return `<div class="qv-note"><b>${esc(prov.label || pid)}</b>` +
        (prov.unavailable_reason ? `<div class="qv-why">${esc(prov.unavailable_reason)}</div>` : "") +
        lines.map((d) => `<div class="qv-detail">${esc(d)}</div>`).join("") + "</div>";
    })
    .filter(Boolean);
  const head =
    "<div class=\"rt-note muted\">Free text is reproduced as the provider sent it, after credential-shaped " +
    "substrings were replaced with [REDACTED] on the server. Keys and tokens never reach this page.</div>";
  return out.length ? head + out.join("") : head + "<div class=\"muted\">No provider notes.</div>";
}

// quotaview.js:363-377 — the profile at a glance KPI strip.
export function qvKpis(pdata: QuotaProfile | null | undefined): string {
  const provs = Object.values(pdata?.providers || {});
  if (!provs.length) return "";
  const avail = provs.filter((p) => !p.unavailable_reason).length;
  const near = provs.filter((p) => p.attention).length;
  const keys = provs.flatMap((p) => p.accounts || []);
  const usable = keys.filter((a) => a.status === "ok").length;
  const tile = (v: string | number, l: string, cls?: string) =>
    `<div class="qv-kpi${cls ? ` ${cls}` : ""}"><b class="qv-kv">${v}</b><span>${esc(l)}</span></div>`;
  return "<div class=\"qv-kpis\">" +
    tile(provs.length, provs.length === 1 ? "provider" : "providers") +
    tile(`${avail}/${provs.length}`, "available", avail < provs.length ? "qv-kpi-warn" : "") +
    tile(near, "near limit", near ? "qv-kpi-bad" : "qv-kpi-ok") +
    (keys.length
      ? tile(`${usable}/${keys.length}`, "keys usable", usable < keys.length ? "qv-kpi-warn" : "")
      : "") +
    "</div>";
}

// quotaview.js:449-470 — fleet overview, derived from the provider rows only.
export function qvFleet(data: QuotaData): string {
  const all = data.profiles || {};
  const names = Object.keys(all).sort();
  const provs: QuotaProvider[] = [];
  for (const n of names) provs.push(...Object.values((all[n] || {}).providers || {}));
  if (!provs.length) return "";
  const avail = provs.filter((p) => !p.unavailable_reason).length;
  const near = provs.filter((p) => p.attention).length;
  const SPENT = ["exhausted", "dead"];
  const keys = provs.flatMap((p) => p.accounts || []);
  const usable = keys.filter((a) => !SPENT.includes(String(a.status))).length;
  const tile = (v: string | number, l: string, cls?: string) =>
    `<div class="qv-fkpi${cls ? ` ${cls}` : ""}"><b class="qv-kv">${v}</b><span>${esc(l)}</span></div>`;
  return "<div class=\"qv-fleet\">" +
    tile(provs.length, "providers") +
    tile(`${avail}/${provs.length}`, "with figures", avail < provs.length ? "qv-kpi-warn" : "") +
    tile(near, "near limit", near ? "qv-kpi-bad" : "qv-kpi-ok") +
    (keys.length
      ? tile(`${usable}/${keys.length}`, "keys usable", usable < keys.length ? "qv-kpi-warn" : "")
      : "") +
    "</div>";
}

// quotaview.js:477-488 — one explainer card for every uncached profile.
export function qvUncached(data: QuotaData): string {
  const all = data.profiles || {};
  const empty = Object.keys(all)
    .sort()
    .filter((n) => !Object.keys((all[n] || {}).providers || {}).length);
  if (!empty.length) return "";
  const list = empty.map((n) => esc(n)).join(", ");
  const note = (all[empty[0]] || {}).note || "no-quota-cache";
  return `<div class="card rt-card qv-uncached"><b class="lbl">No quota data (${esc(note)})</b>` +
    `<div class="muted rt-cbody">The Hermes quota plugin has not cached ${empty.length === 1 ? "profile" : "profiles"} ${list}. ` +
    "It stores one cache per profile home, so a profile only shows up here after " +
    "Hermes has run under it with the quota plugin installed.</div></div>";
}

// quotaview.js:381-417 — one profile section: folding header + current card.
export function qvSection(
  name: string,
  pdata: QuotaProfile,
  page: string,
  data: QuotaData,
  folded: Set<string>,
): string {
  const card = (id: string, title: string, sub: string, body: string) => {
    const key = `${name}|${id}`;
    return `<details class="card rt-card" data-qvfold="${escA(key)}"${folded.has(key) ? "" : " open"}>` +
      `<summary class="lbl">${esc(title)}${sub ? ` <span class="muted rt-lblsub">${esc(sub)}</span>` : ""}</summary>` +
      `<div class="rt-cbody">${body}</div></details>`;
  };
  const PAGES: Record<string, () => string> = {
    headroom: () =>
      card("headroom", "Provider headroom", "share of each usage window consumed, worst first", qvProviders(pdata, qvAttention(data))),
    balances: () => card("balances", "Account balances", "credit the provider reports", qvBalances(pdata)),
    notes: () => card("notes", "Provider notes", "as sent, after scrubbing", qvNotes(pdata)),
  };
  const body = (PAGES[page] || PAGES.headroom)();
  const provs = Object.values(pdata.providers || {});
  const n = provs.length;
  const near = provs.filter((p) => p.attention).length;
  const badge = near
    ? `<span class="rt-auth rt-warn">${near} near limit</span>`
    : n
      ? "<span class=\"rt-auth rt-ok\">all clear</span>"
      : "<span class=\"rt-auth rt-mute\">no figures</span>";
  const pkey = `${name}|*`;
  return `<details class="rt-profile" data-profile="${escA(name)}" data-qvfold="${escA(pkey)}"${folded.has(pkey) ? "" : " open"}>
    <summary class="rt-phead"><h2>${esc(name)}</h2>
      ${badge}
      <span class="muted">${n ? `${n} provider${n === 1 ? "" : "s"}` : "no providers cached"}${
        qvAttention(data) === null ? " · threshold unknown" : ""
      }${pdata.cache_fetched_at ? ` · cached ${esc(rtAgo(Date.parse(pdata.cache_fetched_at) / 1000))}` : ""}</span>
      <span class="rt-foldall"><button type="button" data-qvall="open">expand all</button><button type="button" data-qvall="close">collapse all</button></span>
    </summary>${qvKpis(pdata)}${body}</details>`;
}

// The stored folded-set reader, matching qvFolded()/qvSaveFold keys exactly.
export const QV_FOLD_KEY = "hermes-dash-quota-folded";
export const QV_PAGE_KEY = "hermes-dash-quota-page";

export function foldedKeys(raw: string | null): Set<string> {
  try {
    const v = JSON.parse(raw || "[]");
    return v instanceof Array ? new Set(v.map(String)) : new Set();
  } catch {
    return new Set();
  }
}
