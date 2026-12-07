// T-25 RUN A (LLMTELEMET-296): the power model as data + the two derivations
// the Settings page shows live. Constants are carried over verbatim from
// src/llm_telemetry/energy.py (LOCAL_TPS / LOCAL_TPS_DEFAULT / PREFILL_SPEEDUP
// / CACHE_SPEEDUP) and the derivations from charts.js:368-372; ranges come
// from lib/api/settings (serve.py SETTINGS). Nothing here mutates state —
// the client Settings view derives from whatever the user typed.
export const LOCAL_TPS: ReadonlyArray<readonly [string, number]> = [
  ["70b", 11], ["72b", 11], ["34b", 26], ["32b", 28], ["30b", 30],
  ["27b", 33], ["14b", 55], ["13b", 58], ["9b", 66], ["8b", 95], ["7b", 100],
  ["4b", 150], ["3b", 170], ["1.5b", 240], ["1b", 300],
];

export const LOCAL_TPS_DEFAULT = 40;

/** energy.py TPS_NAME_PINS: model names pinned to a LOCAL_TPS size key. */
export const TPS_NAME_PINS: Readonly<Record<string, string>> = {
  "ornith:latest": "9b",
  "clef:latest": "27b",
};

export const PREFILL_SPEEDUP = 12;

export const CACHE_SPEEDUP = 60;

/** usdPerSec(v) — charts.js:368. */
export function usdPerSec(v: {
  electricity_rate_kwh?: number | string;
  gpu_draw_watts?: number | string;
  host_overhead_watts?: number | string;
}): number {
  return (
    ((Number(v.gpu_draw_watts) || 0) + (Number(v.host_overhead_watts) || 0)) / 1000
  ) * ((Number(v.electricity_rate_kwh) || 0) / 3600);
}

/** outPer1M(v, tps) — charts.js:372. */
export function outPer1M(
  v: {
    electricity_rate_kwh?: number | string;
    gpu_draw_watts?: number | string;
    host_overhead_watts?: number | string;
  },
  tps: number,
): number {
  return (usdPerSec(v) * 1e6) / tps;
}

/** hashHue(s) — palette.js:73; stable per-profile default hue. */
export function hashHue(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (260 + (Math.abs(h) % 240)) % 360;
}
