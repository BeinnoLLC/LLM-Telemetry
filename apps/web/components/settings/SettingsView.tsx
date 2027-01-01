"use client";
// T-25 RUN A (LLMTELEMET-296): client Settings view, ported from the legacy
// settings section (dashboard.html:259-373, router.js:190-405, 1025-1104):
// the five cards — electricity & hardware with the live derivation, the
// local-token facts table, refresh intervals, per-profile colour overrides
// (#126) and per-profile logos (#128). Colours/logos are browser-local
// localStorage preferences exactly as legacy (llmtelemetry.profileHue.* /
// .profileLogo.*); saving writes through POST /api/settings with the
// X-LLM-Telemetry header (serve.py HEADER).
import { useEffect, useMemo, useState } from "react";

import {
  CACHE_SPEEDUP,
  LOCAL_TPS,
  LOCAL_TPS_DEFAULT,
  PREFILL_SPEEDUP,
  hashHue,
  outPer1M,
  usdPerSec,
} from "@/lib/settings/power";
import { HEADER, SETTINGS, SETTINGS_DEFAULTS } from "@/lib/settings/bands";

const POWER_KEYS = ["electricity_rate_kwh", "gpu_draw_watts", "host_overhead_watts"] as const;
const INTERVAL_KEYS = ["live_poll_interval_s", "analytics_rebuild_interval_s"] as const;

export interface SettingsProps {
  values: Record<string, number>;
  configFile: string;
  profiles: string[];
  appVersion?: string;
  appBuild?: number;
}

const pvHueKey = (n: string) => `llmtelemetry.profileHue.${n}`;
const pvLogoKey = (n: string) => `llmtelemetry.profileLogo.${n}`;
const LOGO_MAX_BYTES = 200 * 1024;

export default function SettingsView({ values, configFile, profiles, appVersion, appBuild }: SettingsProps) {
  const [v, setV] = useState<Record<string, string>>(() => {
    const seed: Record<string, string> = {};
    for (const k of [...POWER_KEYS, ...INTERVAL_KEYS]) seed[k] = String(values[k] ?? SETTINGS_DEFAULTS[k]);
    return seed;
  });
  const [msg, setMsg] = useState("");
  const [msgKind, setMsgKind] = useState("muted");
  const [saving, setSaving] = useState(false);
  const [hues, setHues] = useState<Record<string, number | null>>({});
  const [logos, setLogos] = useState<Record<string, string | null>>({});

  // Hydrate the browser-local overrides after mount (SSR-safe).
  useEffect(() => {
    const h: Record<string, number | null> = {};
    const l: Record<string, string | null> = {};
    for (const n of profiles) {
      const raw = Number(localStorage.getItem(pvHueKey(n)));
      h[n] = Number.isFinite(raw) && localStorage.getItem(pvHueKey(n)) !== null ? ((raw % 360) + 360) % 360 : null;
      try {
        l[n] = localStorage.getItem(pvLogoKey(n));
      } catch {
        l[n] = null;
      }
    }
    setHues(h);
    setLogos(l);
  }, [profiles]);

  const numeric = useMemo(
    () => Object.fromEntries(Object.entries(v).map(([k, s]) => [k, Number(s)])),
    [v],
  );

  const bad = Object.entries(v)
    .filter(([k, s]) => {
      const range = SETTINGS[k];
      if (!range) return s === "";
      const n = Number(s);
      return s === "" || !Number.isFinite(n) || n < range[0] || n > range[1];
    })
    .map(([k]) => k);

  const changed = [...POWER_KEYS, ...INTERVAL_KEYS].some((k) => Number(v[k]) !== Number(values[k] ?? NaN));

  const derivation = bad.length ? (
    <span className="setbad">Check {bad.join(", ")}: out of range or empty.</span>
  ) : (
    <>
      <code>
        ({Number(v.gpu_draw_watts)} W + {Number(v.host_overhead_watts)} W) / 1000 × ${Number(v.electricity_rate_kwh)} / 3600
      </code>{" "}
      = <b id="setusdsec">${usdPerSec(numeric).toPrecision(2)}</b> per second of inference
      <div className="muted sethint">
        A 30B model at 30 tok/s → <b>${outPer1M(numeric, 30).toFixed(4)}</b> per 1M output tokens,{" "}
        ${(outPer1M(numeric, 30) / PREFILL_SPEEDUP).toFixed(4)} per 1M input,{" "}
        ${(outPer1M(numeric, 30) / CACHE_SPEEDUP).toFixed(4)} per 1M cached. Total draw{" "}
        {Number(v.gpu_draw_watts) + Number(v.host_overhead_watts)} W.
      </div>
    </>
  );

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "content-type": "application/json", [HEADER]: "1" },
        body: JSON.stringify({
          electricity_rate_kwh: Number(v.electricity_rate_kwh),
          gpu_draw_watts: Number(v.gpu_draw_watts),
          host_overhead_watts: Number(v.host_overhead_watts),
          live_poll_interval_s: Number(v.live_poll_interval_s),
          analytics_rebuild_interval_s: Number(v.analytics_rebuild_interval_s),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        setMsgKind("ok");
        setMsg(`Saved to config (${configFile || "config file"}).`);
      } else {
        setMsgKind("err");
        setMsg(body.error || `Save failed (${res.status}).`);
      }
    } catch (e) {
      setMsgKind("err");
      setMsg(String(e));
    } finally {
      setSaving(false);
    }
  };

  const resetDefaults = () => {
    const seed: Record<string, string> = {};
    for (const k of [...POWER_KEYS, ...INTERVAL_KEYS]) seed[k] = String(SETTINGS_DEFAULTS[k]);
    setV(seed);
    setMsgKind("muted");
    setMsg("Defaults restored — not saved yet.");
  };

  const setHue = (n: string, deg: number) => {
    const val = ((Math.round(deg) % 360) + 360) % 360;
    setHues((h) => ({ ...h, [n]: val }));
    try {
      localStorage.setItem(pvHueKey(n), String(val));
    } catch {
      /* storage unavailable */
    }
  };

  const resetHues = () => {
    const h: Record<string, number | null> = {};
    for (const n of profiles) {
      h[n] = null;
      try {
        localStorage.removeItem(pvHueKey(n));
      } catch {
        /* storage unavailable */
      }
    }
    setHues(h);
    setMsgKind("ok");
    setMsg("Reset to name-derived defaults.");
  };

  const setLogo = (n: string, file: File) => {
    if (file.size > LOGO_MAX_BYTES) {
      setMsgKind("err");
      setMsg("Logo too large: 200KB cap per image.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const uri = String(reader.result || "");
      setLogos((l) => ({ ...l, [n]: uri }));
      try {
        localStorage.setItem(pvLogoKey(n), uri);
      } catch {
        /* storage unavailable */
      }
    };
    reader.readAsDataURL(file);
  };

  const clearLogo = (n: string) => {
    setLogos((l) => ({ ...l, [n]: null }));
    try {
      localStorage.removeItem(pvLogoKey(n));
    } catch {
      /* storage unavailable */
    }
  };

  return (
    <main className="view" data-testid="settings-view">
      <h1>Settings</h1>
      <p className="muted">
        Explains each number, recomputes live, and saves to the SAME config file the collectors read.
      </p>
      {appVersion ? (
        <p className="muted" data-testid="app-version" aria-label="Application version">
          Version <code>v{appVersion}</code>
          {typeof appBuild === "number" ? <span className="muted"> (build {appBuild})</span> : null}
        </p>
      ) : null}

      <nav className="setnav" aria-label="Settings sections">
        <button type="button" data-setgo="setcard" onClick={() => document.getElementById("setcard")?.scrollIntoView()}>
          Electricity &amp; hardware
        </button>
        <button type="button" data-setgo="setpricecard" onClick={() => document.getElementById("setpricecard")?.scrollIntoView()}>
          Local token pricing
        </button>
        <button type="button" data-setgo="setintervalscard" onClick={() => document.getElementById("setintervalscard")?.scrollIntoView()}>
          Refresh intervals
        </button>
        <button type="button" data-setgo="setcolorcard" onClick={() => document.getElementById("setcolorcard")?.scrollIntoView()}>
          Profile colours
        </button>
        <button type="button" data-setgo="setlogocard" onClick={() => document.getElementById("setlogocard")?.scrollIntoView()}>
          Profile logos
        </button>
      </nav>

      <section className="card set-card" id="setcard">
        <div className="set-row">
          <span className="lbl">Electricity &amp; hardware</span>
          <span className="muted set-src">config: {configFile}</span>
        </div>
        <p className="set-note">
          <b>Local cost is electricity, not billing.</b> Nobody invoices you for a local run; the power
          is paid to your utility. These numbers turn a second of inference into dollars so a local
          model is never read as free, and so it can be set beside an API bill <i>knowing</i> they are
          different kinds of money.
        </p>
        <div className="setgrid">
          <label className="setf" htmlFor="set_kwh">
            <span className="setl">Electricity rate</span>
            <span className="setin">
              <span className="muted">$</span>
              <input
                id="set_kwh"
                data-key="electricity_rate_kwh"
                type="number"
                step="any"
                min={SETTINGS.electricity_rate_kwh[0]}
                max={SETTINGS.electricity_rate_kwh[1]}
                inputMode="decimal"
                value={v.electricity_rate_kwh}
                onChange={(e) => setV((s) => ({ ...s, electricity_rate_kwh: e.target.value }))}
              />
              <span className="muted">/ kWh</span>
            </span>
            <span className="seth">What your utility charges. Scales every local cost linearly.</span>
          </label>
          <label className="setf" htmlFor="set_gpu">
            <span className="setl">GPU draw under load</span>
            <span className="setin">
              <input
                id="set_gpu"
                data-key="gpu_draw_watts"
                type="number"
                step="any"
                min={SETTINGS.gpu_draw_watts[0]}
                max={SETTINGS.gpu_draw_watts[1]}
                inputMode="numeric"
                value={v.gpu_draw_watts}
                onChange={(e) => setV((s) => ({ ...s, gpu_draw_watts: e.target.value }))}
              />
              <span className="muted">W</span>
            </span>
            <span className="seth">Sustained draw of the inference box while generating.</span>
          </label>
          <label className="setf" htmlFor="set_host">
            <span className="setl">Host overhead</span>
            <span className="setin">
              <input
                id="set_host"
                data-key="host_overhead_watts"
                type="number"
                step="any"
                min={SETTINGS.host_overhead_watts[0]}
                max={SETTINGS.host_overhead_watts[1]}
                inputMode="numeric"
                value={v.host_overhead_watts}
                onChange={(e) => setV((s) => ({ ...s, host_overhead_watts: e.target.value }))}
              />
              <span className="muted">W</span>
            </span>
            <span className="seth">CPU, RAM, fans and PSU loss while a job runs.</span>
          </label>
          <div className="setf">
            <span className="setl">Currency</span>
            <span className="setin">
              <b>USD ($)</b>
            </span>
            <span className="seth">Display only. Every rate on this dashboard is USD; nothing is converted.</span>
          </div>
        </div>
        <div className="setderiv" aria-live="polite">
          {derivation}
        </div>
        <div className="set-row">
          <button type="button" id="setsave" className="setbtn" disabled={!changed || bad.length > 0 || saving} onClick={save}>
            Save to config
          </button>
          <button type="button" id="setreset" className="setbtn setbtn-off" onClick={resetDefaults}>
            Defaults
          </button>
          <span className="setmsg" role="status" data-kind={msgKind}>
            {msg}
          </span>
        </div>
      </section>

      <section className="card set-card" id="setpricecard">
        <div className="lbl mb-1">How a local token is priced</div>
        <p className="muted set-note">
          Read-only: measured on this hardware and fixed in <code>energy.py</code>. Shown so a number
          you disagree with is visible before it is used.
        </p>
        <div className="setfacts2">
          <table className="set-table">
            <thead>
              <tr className="muted">
                <th>Size band</th>
                <th className="text-right">tok/s</th>
                <th className="text-right">$/1M out</th>
              </tr>
            </thead>
            <tbody>
              {LOCAL_TPS.map(([band, tps]) => (
                <tr key={band}>
                  <td>{band}</td>
                  <td className="text-right">{tps}</td>
                  <td className="text-right">${outPer1M(numeric, tps).toFixed(4)}</td>
                </tr>
              ))}
              <tr>
                <td className="muted">unknown size</td>
                <td className="text-right">{LOCAL_TPS_DEFAULT}</td>
                <td className="text-right">${outPer1M(numeric, LOCAL_TPS_DEFAULT).toFixed(4)}</td>
              </tr>
            </tbody>
          </table>
          <ul className="setlist">
            <li>
              <b>Prefill ×{PREFILL_SPEEDUP}</b> cheaper than generating: the prompt is one batched forward pass.
            </li>
            <li>
              <b>Cache read ×{CACHE_SPEEDUP}</b> cheaper: no matmuls, but KV tensors still stream out of VRAM with the GPU powered.
            </li>
            <li>Throughput is measured per model size on the local inference box; a model is matched to the first band in its name.</li>
          </ul>
        </div>
      </section>

      <section className="card set-card" id="setintervalscard">
        <div className="set-row">
          <span className="lbl">Refresh intervals</span>
          <span className="muted set-src">config: {configFile}</span>
        </div>
        <p className="set-note">
          How often the page polls live sessions and rebuilds from a fresh analytics snapshot. Applies
          to this page immediately; Save also makes it the default for the next page load.
        </p>
        <div className="setgrid">
          <label className="setf" htmlFor="set_live_poll">
            <span className="setl">Live poll</span>
            <span className="setin">
              <input
                id="set_live_poll"
                data-key="live_poll_interval_s"
                type="number"
                step="any"
                min={SETTINGS.live_poll_interval_s[0]}
                max={SETTINGS.live_poll_interval_s[1]}
                inputMode="decimal"
                value={v.live_poll_interval_s}
                onChange={(e) => setV((s) => ({ ...s, live_poll_interval_s: e.target.value }))}
              />
              <span className="muted">s</span>
            </span>
            <span className="seth">How often the Live view checks for session changes.</span>
          </label>
          <label className="setf" htmlFor="set_rebuild">
            <span className="setl">Analytics rebuild</span>
            <span className="setin">
              <input
                id="set_rebuild"
                data-key="analytics_rebuild_interval_s"
                type="number"
                step="any"
                min={SETTINGS.analytics_rebuild_interval_s[0]}
                max={SETTINGS.analytics_rebuild_interval_s[1]}
                inputMode="decimal"
                value={v.analytics_rebuild_interval_s}
                onChange={(e) => setV((s) => ({ ...s, analytics_rebuild_interval_s: e.target.value }))}
              />
              <span className="muted">s</span>
            </span>
            <span className="seth">How often the page re-fetches the full analytics snapshot.</span>
          </label>
        </div>
      </section>

      <section className="card set-card" id="setcolorcard">
        <div className="lbl mb-1">Profile colours</div>
        <p className="set-note">
          Each profile&apos;s tab, badges and live-session dots share one colour. Defaults are derived
          from the name so two profiles never collide; override any of them here. Stored in this
          browser only — it never changes what is collected.
        </p>
        <div className="setgrid" id="setcolorgrid">
          {profiles.length === 0 && <div className="muted">No profiles yet.</div>}
          {profiles.map((n) => {
            const h = hues[n] ?? hashHue(n);
            const overridden = hues[n] != null;
            return (
              <div className="setf" data-scname={n} key={n}>
                <span className="setl">
                  {n}
                  {overridden ? <span className="setcustom">Custom</span> : <span className="setcustom" hidden />}
                </span>
                <span className="setin">
                  <span
                    className="setdot"
                    style={{ background: `hsl(${h} var(--hue-dot-s) var(--hue-dot-l))`, border: "1px solid var(--border)" }}
                  />
                  <input
                    type="range"
                    min={0}
                    max={359}
                    step={1}
                    value={h}
                    data-schue={n}
                    aria-label={`${n} hue`}
                    onChange={(e) => setHue(n, Number(e.target.value))}
                  />
                  <span className="muted set-hue" data-schuen={n}>
                    hue {h}°
                  </span>
                </span>
              </div>
            );
          })}
        </div>
        <div className="set-row">
          <button type="button" id="setcolorreset" className="setbtn setbtn-off" onClick={resetHues}>
            Reset to defaults
          </button>
        </div>
      </section>

      <section className="card set-card" id="setlogocard">
        <div className="lbl mb-1">Profile logos</div>
        <p className="set-note">
          Upload a small square image per profile — shown in its tab. Falls back to a colour-matched
          initial when unset. Stored in this browser only, up to 200KB per image; it never changes
          what is collected.
        </p>
        <div className="setgrid" id="setlogogrid">
          {profiles.length === 0 && <div className="muted">No profiles yet.</div>}
          {profiles.map((n) => (
            <div className="setf" data-slname={n} key={n}>
              <span className="setl">{n}</span>
              <span className="setin">
                {logos[n] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logos[n] as string} alt="" width={18} height={18} className="setlogo" />
                ) : (
                  <span className="setlogo-fallback" aria-hidden="true">
                    {(n || "?").trim().charAt(0).toUpperCase() || "?"}
                  </span>
                )}
                <input
                  type="file"
                  accept="image/*"
                  aria-label={`${n} logo`}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setLogo(n, f);
                  }}
                />
                {logos[n] ? (
                  <button type="button" className="setbtn setbtn-off" onClick={() => clearLogo(n)}>
                    Clear
                  </button>
                ) : null}
              </span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
