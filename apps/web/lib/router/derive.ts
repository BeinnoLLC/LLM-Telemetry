// T-24: view-model derivation for the Router view, ported from the legacy
// src/llm_telemetry/web/js/routerview.js (ticket #130). Pure functions only:
// the numbers here must match the Python dashboard byte for byte, so the
// legacy formulas (rtHue, rtAgo, share percentages, decision counters) are
// carried over unchanged and nothing is invented.
import { RT_SVG } from "@/lib/home-board/provider-icons";
import type {
  RouterDecisions,
  RouterEndpoint,
  RouterProfile,
  RouterTier,
  RouterTierRouter,
  RouterVocab,
} from "./types";

// routerview.js:28 — the X wordmark is the sanctioned brand mark for xAI.
// The T-20 ball-icon module omits it (balls never show it), but the Router
// model chips must render the same provider mark as the legacy dashboard.
export const X_PATH =
  "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.917ZM17.61 20.644h2.039L6.486 3.24H4.298Z";
export const ROUTER_SVG: Record<string, string> = { ...RT_SVG, x: X_PATH };

// routerview.js:17-21 — one fixed hue per tier, so the same tier is the same
// colour in the chart, the matrix and the decision log.
export const RT_TIER_HUE: Record<string, number> = {
  trivial: 160,
  monitoring: 195,
  test: 45,
  automation: 28,
  research: 265,
  writing: 320,
  normal: 215,
  complex: 0,
  plan: 290,
};

export function rtHue(t: string): number {
  return t in RT_TIER_HUE ? RT_TIER_HUE[t] : 220;
}

// routerview.js:39-54 — provider mark table. `svg` is a key into the shared
// provider-icons module's RT_SVG; `mono` is the legacy monogram tile for
// providers with no brand path; `c` is a --prov-* token name.
export interface RtLogoSpec {
  svg: string;
  mono: string;
  /** true = render the neutral hexagon instead of a letter tile. */
  hexagon?: boolean;
  c: string;
  name: string;
}

export const RT_LOGO: Record<string, RtLogoSpec> = {
  anthropic: { svg: "anthropic", mono: "A", c: "--prov-anthropic", name: "Anthropic" },
  xai: { svg: "x", mono: "✕", c: "--prov-xai", name: "xAI (Grok)" },
  "openai-codex": { svg: "openai", mono: "◉", c: "--prov-openai", name: "OpenAI (ChatGPT sign-in)" },
  openai: { svg: "openai", mono: "◉", c: "--prov-openai", name: "OpenAI" },
  gemini: { svg: "googlegemini", mono: "G", c: "--prov-gemini", name: "Google Gemini" },
  local: { svg: "ollama", mono: "▣", c: "--prov-local", name: "Self-hosted (Ollama)" },
  "ollama-cloud": { svg: "ollama", mono: "☁", c: "--prov-ollama-cloud", name: "Ollama Cloud" },
  openrouter: { svg: "openrouter", mono: "OR", c: "--prov-openrouter", name: "OpenRouter" },
  copilot: { svg: "githubcopilot", mono: "GH", c: "--prov-copilot", name: "GitHub Copilot" },
  "opencode-go": { svg: "opencode", mono: "OC", c: "--prov-opencode-go", name: "OpenCode Go" },
  deepseek: { svg: "deepseek", mono: "DS", c: "--prov-deepseek", name: "DeepSeek" },
  nous: { svg: "", mono: "N", c: "--prov-nous", name: "Nous Portal" },
  fireworks: { svg: "", mono: "FW", c: "--prov-fireworks", name: "Fireworks" },
  moa: { svg: "", mono: "⬡", c: "--prov-moa", name: "Mixture of agents" },
};

// The payload spells the Grok provider several ways (slot "grok-code",
// slug "x-ai", domain "x.ai"); they all mean the xai entry.
const PROV_ALIAS: Record<string, string> = {
  grok: "xai",
  "x-ai": "xai",
  "x.ai": "xai",
  google: "gemini",
  ollama: "local",
};

export function rtLogoSpec(prov: string | null | undefined): RtLogoSpec {
  const key = PROV_ALIAS[prov || ""] || prov || "";
  return (
    RT_LOGO[key] || {
      // Unknown providers get the neutral hexagon, never a letter tile: the
      // legacy `prov.slice(0, 2).toUpperCase()` fallback turned a model-name
      // guess into a "CL" monogram, which is a hard-rule regression. Known
      // entries keep their spec (incl. the legacy mono tiles for nous /
      // fireworks / moa, as the legacy router table shows them).
      svg: "",
      mono: "",
      hexagon: true,
      c: "--prov-unknown",
      name: prov || "unknown",
    }
  );
}

// routerview.js:77-83 — auth badge classes.
export const RT_AUTH: Record<string, { t: string; cls: string }> = {
  oauth: { t: "OAuth", cls: "ok" },
  api_key: { t: "API key", cls: "ok" },
  mixed: { t: "OAuth + key", cls: "ok" },
  none: { t: "No auth", cls: "mute" },
  unknown: { t: "No credential", cls: "bad" },
};

export function rtAuthSpec(a: string | undefined): { t: string; cls: string } {
  return RT_AUTH[a || ""] || RT_AUTH.unknown;
}

// routerview.js:89-93 — credential status chip class.
export function rtStatusCls(st: string | null | undefined): string | null {
  if (!st) return null;
  return st === "ok" ? "ok" : st === "dead" || st === "revoked" ? "bad" : "warn";
}

// routerview.js:94-99 — relative time, identical rounding to the legacy.
export function rtAgo(ts: number): string {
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

// routerview.js:105-119 — the turn's journey, as one horizontal strip.
export interface RtFlowStep {
  ico: string;
  title: string;
  sub: string;
}

export function rtFlowSteps(tr: RouterTierRouter): RtFlowStep[] {
  const cl = tr.classifier || {};
  return [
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
  ].map(([ico, title, sub]) => ({ ico, title, sub }));
}

// routerview.js:123-167 — the responsibility chart, flattened into data.
export interface RtTierCard {
  tier: RouterTier;
  hue: number;
  modeLabel: string;
  modeTitle: string;
  isDefault: boolean;
  n: number;
  pct: number;
  whys: { category: string; level: string }[];
  pool: RouterEndpoint[];
  fallback: RouterEndpoint[];
  escalateTo: string | null;
}

export interface RtChartModel {
  primary: RouterEndpoint | null;
  primaryEffort?: string;
  primaryAuthType?: string;
  primaryNote: string;
  classifierPool: RouterEndpoint[];
  classifierTurns: number;
  cards: RtTierCard[];
  byModel: Record<string, number>;
}

export function rtChart(p: RouterProfile): RtChartModel | null {
  const tr = p.tier_router;
  if (!tr) return null;
  const dec: Partial<RouterDecisions> = p.decisions || {};
  const hits = dec.by_model || {};
  const byTier = dec.by_tier || {};
  const total = dec.total || 0;
  const cards: RtTierCard[] = tr.tiers.map((t) => {
    const n = byTier[t.name] || 0;
    const pct = total ? Math.round((100 * n) / total) : 0;
    return {
      tier: t,
      hue: rtHue(t.name),
      modeLabel: t.mode === "round_robin" ? "round-robin" : t.mode,
      modeTitle: t.mode === "priority" ? "strict order: first healthy model" : "spread turns across the pool",
      isDefault: t.name === tr.default_tier,
      n,
      pct,
      whys: t.why || [],
      pool: t.pool || [],
      fallback: t.fallback || [],
      escalateTo: t.escalate_to || null,
    };
  });
  return {
    primary: p.primary || null,
    primaryEffort: p.primary?.effort,
    primaryAuthType: p.primary?.provider ? p.auth?.[p.primary.provider]?.type : undefined,
    primaryNote: tr.enabled
      ? tr.restore_primary
        ? "The router swaps a tier model in per turn, then restores this one."
        : "The router swaps a tier model in per turn."
      : "Handles every turn — the router is off.",
    classifierPool: tr.classifier?.pool || [],
    classifierTurns: tr.classifier?.history_turns || 0,
    cards,
    byModel: hits,
  };
}

// routerview.js:170-184 — category x level -> tier matrix, with classifier counts.
export interface RtMatrixModel {
  levels: { name: string; doc: string }[];
  rows: {
    category: string;
    doc: string;
    cells: { tier: string | null; custom: boolean; n: number }[];
  }[];
}

export function rtMatrix(p: RouterProfile, vocab: RouterVocab): RtMatrixModel {
  const tr = p.tier_router;
  const routes = tr?.routes || {};
  const cats = vocab.categories || Object.keys(routes);
  const lvls = vocab.levels || ["easy", "medium", "hard"];
  const byRoute = p.decisions?.by_route || {};
  const custom = new Set(tr?.custom_routes || []);
  const cdoc = vocab.category_doc || {};
  const ldoc = vocab.level_doc || {};
  return {
    levels: lvls.map((l) => ({ name: l, doc: ldoc[l] || "" })),
    rows: cats.map((c) => ({
      category: c,
      doc: cdoc[c] || "",
      cells: lvls.map((l) => {
        const t = (routes[c] || {})[l] || null;
        return { tier: t, custom: custom.has(`${c}/${l}`), n: byRoute[`${c}/${l}`] || 0 };
      }),
    })),
  };
}

// routerview.js:187-199 — background workers: tasks, delegation, MoA.
export interface RtWorkerRow {
  name: string;
  label: string;
  e: RouterEndpoint | null;
  authType?: string;
  fallbacks: number;
  doc: string;
}

export function rtWorkers(p: RouterProfile): RtWorkerRow[] {
  const rows: RtWorkerRow[] = (p.tasks || []).map((t) => ({
    name: t.task || "",
    label: (t.task || "").replace(/_/g, " "),
    e: t,
    authType: t.provider ? p.auth?.[t.provider]?.type : undefined,
    fallbacks: t.fallbacks || 0,
    doc: t.doc || "",
  }));
  if (p.delegation) {
    rows.push({
      name: "delegation",
      label: "delegation",
      e: p.delegation,
      authType: p.delegation.provider ? p.auth?.[p.delegation.provider]?.type : undefined,
      fallbacks: p.delegation.fallbacks || 0,
      doc: `Subagents (up to ${p.delegation.max_children || "?"} at once).`,
    });
  }
  if (p.moa) {
    rows.push({
      name: "mixture of agents",
      label: "mixture of agents",
      e: p.moa.agg,
      authType: undefined,
      fallbacks: 0,
      doc: `Aggregates ${p.moa.refs.length} reference models${p.moa.fanout ? ` (${p.moa.fanout})` : ""}.`,
    });
  }
  return rows;
}

// routerview.js:201-222 — providers & auth table. `models` counts distinct
// models this profile can send to each slot, from every role the profile uses.
export interface RtAuthRow {
  slot: string;
  prov: string;
  showProv: boolean;
  type: string;
  creds: { label: string; kind: string; source: string; status: string | null }[];
  note: string;
  modelsCount: number;
}

export function rtAuthTable(p: RouterProfile): RtAuthRow[] {
  const auth = p.auth || {};
  const slots = Object.keys(auth);
  const models: Record<string, Set<string>> = {};
  const add = (e?: RouterEndpoint | null) => {
    if (e && e.provider) (models[e.provider] = models[e.provider] || new Set()).add(e.model);
  };
  add(p.primary);
  (p.chain || []).forEach(add);
  (p.tasks || []).forEach(add);
  add(p.delegation);
  const tr = p.tier_router;
  if (tr) {
    (tr.classifier?.pool || []).forEach(add);
    tr.tiers.forEach((t) => {
      (t.pool || []).forEach(add);
      (t.fallback || []).forEach(add);
    });
  }
  return slots.map((s) => {
    const a = auth[s];
    return {
      slot: s,
      prov: a.prov,
      showProv: s !== a.prov,
      type: a.type,
      creds: (a.creds || []).map((c) => ({
        label: c.label || c.source || "",
        kind: c.auth_type === "oauth" ? "OAuth" : "API key",
        source: c.source || "",
        status: rtStatusCls(c.last_status),
      })),
      note: a.note || "",
      modelsCount: models[s] ? models[s].size : 0,
    };
  });
}

// routerview.js:224-239 — the decision log page.
export interface RtDecisionsModel {
  kpis: { v: number; l: string; bad: boolean }[];
  fails: { m: string; n: number }[];
  recent: {
    ts: number;
    ago: string;
    reason: string;
    tier: string;
    used: string;
    differs: boolean;
    model: string;
    prov: string;
  }[];
  windowDays: number;
}

export function rtDecisions(p: RouterProfile): RtDecisionsModel | null {
  const d = p.decisions;
  if (!d) return null;
  const fails = Object.entries(d.classifier_failures || {})
    .map(([m, n]) => ({ m, n }))
    .sort((a, b) => b.n - a.n);
  const kpi = (v: number, l: string, bad: boolean) => ({ v, l, bad });
  const kpis = [
    kpi(d.total, "decisions", false),
    kpi(d.escalations, "escalated", false),
    kpi(d.defaulted, "default tier (no label)", true),
    kpi(d.failed_open, "router failed open", true),
    kpi(d.budget_exhausted, "classifier budget out", true),
  ];
  return {
    kpis,
    fails,
    recent: (d.recent || []).map((r) => ({
      ts: r.ts,
      ago: rtAgo(r.ts),
      reason: r.reason.replace(/^classifier:/, "").replace("/", " · "),
      tier: r.tier,
      used: r.used,
      differs: r.used !== r.tier,
      model: r.model,
      prov: r.prov,
    })),
    windowDays: d.window_days || 7,
  };
}

// routerview.js:327-331 — the disabled-router fallback: the model chain.
export interface RtChainHop {
  i: number;
  label: string;
  e: RouterEndpoint | null;
  authType?: string;
}

export function rtChain(p: RouterProfile): RtChainHop[] {
  const chain = [p.primary, ...(p.chain || [])];
  return chain.map((e, i) => ({
    i,
    label: i ? `fallback ${i}` : "primary",
    e: e || null,
    authType: e?.provider ? p.auth?.[e.provider]?.type : undefined,
  }));
}

// routerview.js:245-251 — the tab's sub-pages.
export const RT_PAGES: { id: string; label: string; tip: string }[] = [
  { id: "overview", label: "Overview", tip: "How a turn is routed, and which model owns what" },
  { id: "matrix", label: "Matrix", tip: "Category x level to tier, with real classifier counts" },
  { id: "decisions", label: "Decisions", tip: "What the router actually did, from the agent log" },
  { id: "workers", label: "Workers", tip: "Background tasks, subagents and MoA" },
  { id: "providers", label: "Providers", tip: "Credential type, source and pool status per slot" },
];

// routerview.js:394-398 + 399 — the sub-page strip and compact mode.
export function rtPageGet(page: string | undefined): string {
  return RT_PAGES.some((p) => p.id === page) ? (page as string) : "overview";
}

export const RT_COMPACT_AT = 3;
