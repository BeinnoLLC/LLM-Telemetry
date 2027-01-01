// T-25 (LLMTELEMET-296): DOM-parity tests for the Settings port.
// renderToStaticMarkup snapshots pin the legacy markup contract
// (dashboard.html 259-373 settings).
// views show profile fallback initials, not provider marks.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import SettingsView from "@/components/settings/SettingsView";
import { LOCAL_TPS, PREFILL_SPEEDUP, CACHE_SPEEDUP, usdPerSec, outPer1M } from "@/lib/settings/power";
import { SETTINGS, SETTINGS_DEFAULTS } from "@/lib/settings/bands";

describe("settings view", () => {
  const props = {
    values: { ...SETTINGS_DEFAULTS },
    configFile: "config.json",
    profiles: ["work", "personal"],
  };

  it("renders the five legacy cards with the setnav anchors", () => {
    const html = renderToStaticMarkup(<SettingsView {...props} />);
    for (const id of ["setcard", "setpricecard", "setintervalscard", "setcolorcard", "setlogocard"]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toContain("Electricity &amp; hardware");
  });

  it("shows the app version and build number when provided", () => {
    const html = renderToStaticMarkup(<SettingsView {...props} appVersion="0.2.0" appBuild={7} />);
    expect(html).toContain('data-testid="app-version"');
    expect(html).toContain("v0.2.0");
    expect(html).toContain("build 7");
  });

  it("prefills the power inputs from the config values (serve.py current())", () => {
    const html = renderToStaticMarkup(<SettingsView {...props} />);
    expect(html).toContain(`value="${SETTINGS_DEFAULTS.electricity_rate_kwh}"`);
    expect(html).toContain(`value="${SETTINGS_DEFAULTS.gpu_draw_watts}"`);
    expect(html).toContain(`value="${SETTINGS_DEFAULTS.host_overhead_watts}"`);
  });

  it("shows the live derivation for the defaults (charts.js:368)", () => {
    const html = renderToStaticMarkup(<SettingsView {...props} />);
    expect(html).toContain("per second of inference");
    const usd = usdPerSec(SETTINGS_DEFAULTS);
    expect(html).toContain(`$${usd.toPrecision(2)}`);
    expect(html).toContain("per 1M output tokens");
  });

  it("flags out-of-range input as an error, not a derivation", () => {
    const html = renderToStaticMarkup(
      <SettingsView {...props} values={{ ...SETTINGS_DEFAULTS, gpu_draw_watts: SETTINGS.gpu_draw_watts[1] + 5 }} />,
    );
    expect(html).toContain("out of range");
  });

  it("facts table lists every LOCAL_TPS band plus the unknown-size row", () => {
    const html = renderToStaticMarkup(<SettingsView {...props} />);
    for (const [band] of LOCAL_TPS) expect(html).toContain(`<td>${band}</td>`);
    expect(html).toContain("unknown size");
    expect(html).toContain(`Prefill ×${PREFILL_SPEEDUP}`);
    expect(html).toContain(`Cache read ×${CACHE_SPEEDUP}`);
  });

  it("profile colour rows carry the name-derived default hue", () => {
    const html = renderToStaticMarkup(<SettingsView {...props} />);
    expect(html).toContain('data-scname="work"');
    expect(html).toContain('data-scname="personal"');
    expect(html).toContain('type="range"');
  });

  it("profile logo rows show a colour-matched initial fallback (router.js:1088)", () => {
    const html = renderToStaticMarkup(<SettingsView {...props} />);
    expect(html).toContain('data-slname="work"');
    expect(html).toContain(">W</span>");
  });

  it("outPer1M matches the legacy formula at the 30 tok/s band", () => {
    expect(outPer1M(SETTINGS_DEFAULTS, 30)).toBeCloseTo((usdPerSec(SETTINGS_DEFAULTS) * 1e6) / 30, 9);
  });
});
