// Legacy port: tests/check_profile_tabs_stable.js (T-26 Run H, LLMTELEMET-297).
// Ported: the Settings "Profile colours" half, against the real
// components/settings/SettingsView.tsx (default hue = hashHue(name), slider
// override persisted under llmtelemetry.profileHue.<n>, Reset to defaults).
// Skipped: the header .pchip tab strip and live badges — Next has no profile
// tab strip (tests/check_profile_tabs_stable.js asserts on legacy #ptabs).
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import SettingsView from "@/components/settings/SettingsView";
import { SETTINGS_DEFAULTS } from "@/lib/settings/bands";
import { hashHue } from "@/lib/settings/power";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const PROFILES = ["work", "personal"];
const NEW_HUE = 123;
let host: HTMLDivElement;
let root: Root;

async function mount() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(<SettingsView values={{ ...SETTINGS_DEFAULTS }} configFile="config.json" profiles={PROFILES} />);
  });
}
const slider = (n: string) => host.querySelector<HTMLInputElement>(`input[data-schue="${n}"]`)!;
async function slide(n: string, v: number) {
  const el = slider(n);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, String(v));
  await act(async () => {
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(async () => {
  localStorage.clear();
  await mount();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("check_profile_tabs_stable.js — profile colours", () => {
  it("sample has 2+ profiles and the colour grid has one row per profile", () => {
    expect(PROFILES.length).toBeGreaterThanOrEqual(2);
    expect(host.querySelector("#setcolorgrid")).not.toBeNull();
    expect(host.querySelectorAll("#setcolorgrid [data-scname]").length).toBe(PROFILES.length);
  });
  it("default hue is the deterministic hashHue(name), an integer 0-359", () => {
    for (const n of PROFILES) {
      const h = hashHue(n);
      expect(Number.isInteger(h) && h >= 0 && h < 360).toBe(true);
      expect(Number(slider(n).value)).toBe(h);
    }
  });
  it("moving a slider persists the override and relabels the row", async () => {
    await slide("work", NEW_HUE);
    expect(localStorage.getItem("llmtelemetry.profileHue.work")).toBe(String(NEW_HUE));
    expect(host.querySelector('[data-schuen="work"]')!.textContent).toContain(`hue ${NEW_HUE}`);
    expect(Number(slider("personal").value)).toBe(hashHue("personal"));
  });
  it("an override survives a fresh mount (persistence)", async () => {
    await slide("work", NEW_HUE);
    act(() => root.unmount());
    host.remove();
    await mount();
    expect(Number(slider("work").value)).toBe(NEW_HUE);
  });
  it("the row count is unchanged after interacting", async () => {
    await slide("work", NEW_HUE);
    expect(host.querySelectorAll("#setcolorgrid [data-scname]").length).toBe(PROFILES.length);
  });
  it("Reset to defaults removes the override and restores hashHue", async () => {
    await slide("work", NEW_HUE);
    await act(async () => {
      host.querySelector<HTMLButtonElement>("#setcolorreset")!.click();
    });
    expect(localStorage.getItem("llmtelemetry.profileHue.work")).toBeNull();
    expect(Number(slider("work").value)).toBe(hashHue("work"));
  });
  // skip-reason: no header profile tab strip (.pchip, --h) in apps/web (tests/check_profile_tabs_stable.js)
  it.skip("every tab chip has class pchip and a --h:<hue> style", () => {});
  // skip-reason: no header profile tab strip in apps/web (tests/check_profile_tabs_stable.js)
  it.skip("tab chip count unchanged after interacting with the tabs", () => {});
  // skip-reason: no live profile badge reading the hue in apps/web (tests/check_profile_tabs_stable.js)
  it.skip("the tab chip and live badges repaint with the overridden hue", () => {});
});
