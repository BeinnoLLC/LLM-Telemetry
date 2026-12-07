// T-25 RUN A (LLMTELEMET-296): client-safe settings constants. These were in
// lib/api/settings (serve.py port) but that module also imports node:fs —
// verboten from a "use client" component — so the pure data lives here and
// lib/api/settings re-exports it. Single source of truth is preserved: the
// API route and the client view read the same values.
/** Power-model keys and their inclusive numeric ranges (serve.py SETTINGS). */
export const SETTINGS: Record<string, [number, number]> = {
  electricity_rate_kwh: [0.0001, 10.0],
  gpu_draw_watts: [1.0, 5000.0],
  host_overhead_watts: [0.0, 5000.0],
  live_poll_interval_s: [1.0, 60.0],
  analytics_rebuild_interval_s: [10.0, 600.0],
};

/** Dataclass defaults from config.py Config, used when a key is absent. */
export const SETTINGS_DEFAULTS: Record<string, number> = {
  electricity_rate_kwh: 0.047,
  gpu_draw_watts: 350,
  host_overhead_watts: 90,
  live_poll_interval_s: 5.0,
  analytics_rebuild_interval_s: 60.0,
};

/** serve.py HEADER — required on every write/refresh request. */
export const HEADER = "X-LLM-Telemetry";
