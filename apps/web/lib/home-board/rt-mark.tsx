// Provider brand marks shared by the four page ports (Router, Rankings, Quota,
// Health). Resolution and the spec table live in lib/router/derive.ts, which is
// a verbatim carry-over of routerview.js:24-68. This module adds:
//   - buildModelProv / provMarkFor: views.js:236-252 (MODEL_PROV + provLogoSvg)
//     without the module-global state (a server render must stay pure).
//   - ProvMark: an SVG-only mark. When the spec has no brand path the neutral
//     hexagon icon is used — never a letter or monogram. The legacy page falls
//     back to two-letter tiles for unknown providers, which is a hard-rule
//     regression here: providerOf('model-name') guessed "cloud" and rendered a
//     "CL" tile where the legacy page showed Gemini / OpenCode / Ollama marks.
// RouterView keeps its own RtLogo (mono tiles for known no-path entries, as
// the legacy router table shows them); these views never render letters.
import type { CSSProperties } from "react";

import { provOf, short } from "@/lib/usage-cost/usage";
import { HEXAGON_PATH } from "@/lib/home-board/provider-icons";
import { ROUTER_SVG, rtLogoSpec } from "@/lib/router/derive";

// Deliberately NOT re-exporting rtLogoSpec here: its RtLogoSpec carries a
// `mono` tile for the legacy router table's no-path trio, and this module is
// the letter-free contract for the four page views. Anything that needs a
// mono tile imports lib/router/derive directly (RouterView only).

/** One billing row's provider evidence (views.js:236-243). */
export type ProvEvidence = {
  model?: string | null;
  provider?: string | null;
  base_url?: string | null;
};

/**
 * Billing rows live at profiles[*].rows in analytics-data.json — there is no
 * top-level rows array. Flatten every profile's rows, the way the legacy page
 * feeds buildModelProv(DATA.rows) with the rows it is about to render.
 */
export function billingRows(
  data:
    | { profiles?: Record<string, { rows?: readonly (ProvEvidence | null | undefined)[] | null }> | null }
    | null
    | undefined,
): ProvEvidence[] {
  const out: ProvEvidence[] = [];
  for (const p of Object.values(data?.profiles || {})) {
    for (const r of p?.rows || []) if (r) out.push(r);
  }
  return out;
}

/**
 * views.js:236-243 without the mutable module global: short model name -> the
 * provider key its billing row carries. First sighting wins, exactly as the
 * legacy `if(!MODEL_PROV[sm])` guard does.
 */
export function buildModelProv(
  rows: readonly ProvEvidence[] | null | undefined,
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const r of rows || []) {
    if (!r) continue;
    const sm = short(r.model);
    if (sm && !map[sm]) map[sm] = provOf(r.provider, r.model, r.base_url);
  }
  return map;
}

/** provLogoSvg's key resolution (views.js:249-251): explicit key, then the
 * billing evidence map, then the model-name shape. */
export function provMarkFor(
  map: Record<string, string> | null | undefined,
  model: string | null | undefined,
  provKey?: string | null,
): string {
  if (provKey) return provKey;
  const sm = short(model);
  if (map && map[sm]) return map[sm];
  return provOf("", model, "");
}

/**
 * ProvMark: brand path when the spec carries one, the neutral hexagon
 * otherwise. Never a letter — the letterless sibling of RouterView's RtLogo.
 */
export function ProvMark({
  prov,
  size = 14,
  className,
  style,
}: {
  prov: string | null | undefined;
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const s = rtLogoSpec(prov);
  const d = s.svg ? ROUTER_SVG[s.svg] : null;
  const path = d || HEXAGON_PATH;
  const px = size || 14;
  return (
    <svg
      className={className || "rt-logo-svg"}
      viewBox="0 0 24 24"
      role="img"
      aria-label={s.name}
      style={{
        width: px,
        height: px,
        verticalAlign: "-2px",
        fill: `var(${s.c})`,
        flex: "none",
        ...style,
      }}
    >
      <path d={path} />
    </svg>
  );
}
