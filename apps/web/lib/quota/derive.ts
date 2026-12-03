// T-24: derivation for the Quota view, ported from quotaview.js function for
// function (line refs in comments are the legacy's). Pure functions; every
// legacy threshold carries over unchanged so the numbers stay byte-identical
// with the Python dashboard. The Life-view helpers (qvStat/renderLifeQuota)
// are out of T-24's page scope and stay unported (lib/life-flow/quota.ts has
// its own). Markup lives in components/quota/quotaParts.tsx as JSX; this
// module is only the numbers-and-words layer.
import type { QuotaAccount, QuotaData, QuotaProvider } from "./types";

// One question per sub-page, as on the Router tab (quotaview.js:29-33).
export const QV_PAGES: Array<[string, string, string]> = [
  ["headroom", "Headroom", "Where each provider stands, worst first"],
  ["balances", "Balances", "Account credit reported by the provider"],
  ["notes", "Notes", "Provider messages, with secrets scrubbed"],
];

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
  // The field is a prefixed slug ("file:...", "oauth:...") — the prefix is
  // the kind of source, the rest is a path we never show.
  const key = raw.split(/[:/]/)[0].toLowerCase();
  return words[key] || words[raw.toLowerCase()] || "";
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
