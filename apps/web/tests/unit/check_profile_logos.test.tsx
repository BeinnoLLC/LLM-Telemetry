// Legacy port: tests/check_profile_logos.js (T-26 Run H, LLMTELEMET-297).
// Ported: the Settings "Profile logos" flow against the real
// components/settings/SettingsView.tsx (#setlogogrid rows, image/* file
// input, data-URI stored under llmtelemetry.profileLogo.<n>, Clear restores
// the identical fallback, persistence across a fresh mount, 200KB cap).
// Legacy drove profileLogoSet() because jsdom FileReader was unreliable in
// that harness; here the real file input + FileReader path is exercised.
// Skipped: header tab chip <img> and profileIconHtml — no tab strip in Next.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import SettingsView from "@/components/settings/SettingsView";
import { SETTINGS_DEFAULTS } from "@/lib/settings/bands";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const PROFILES = ["work", "personal"];
const FAKE_LOGO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB";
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
const row = (n: string) => host.querySelector(`#setlogogrid [data-slname="${n}"]`)!;
const fileInput = (n: string) => row(n).querySelector<HTMLInputElement>('input[type="file"]')!;
const clearBtn = (n: string) => [...row(n).querySelectorAll("button")].find((b) => /clear/i.test(b.textContent || ""));
async function upload(n: string, file: File) {
  const el = fileInput(n);
  Object.defineProperty(el, "files", { value: [file], configurable: true });
  await act(async () => {
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
  for (let i = 0; i < 50 && !localStorage.getItem(`llmtelemetry.profileLogo.${n}`); i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
}
const png = () => new File([Buffer.from(FAKE_LOGO.split(",")[1], "base64")], "logo.png", { type: "image/png" });

beforeEach(async () => {
  localStorage.clear();
  await mount();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("check_profile_logos.js — profile logos", () => {
  it("a fresh profile has no logo override and shows the initial fallback, no <img>", () => {
    expect(localStorage.getItem("llmtelemetry.profileLogo.work")).toBeNull();
    expect(row("work").querySelector("img")).toBeNull();
    expect(row("work").querySelector(".setlogo-fallback")!.textContent!.trim()).toBe("W");
  });
  it("Settings has #setlogogrid with one row per profile", () => {
    expect(host.querySelector("#setlogogrid")).not.toBeNull();
    expect(host.querySelectorAll("#setlogogrid [data-slname]").length).toBe(PROFILES.length);
  });
  it("each row has an image/* file input and no Clear button until a logo is set", () => {
    expect(fileInput("work").getAttribute("accept")).toBe("image/*");
    expect(clearBtn("work")).toBeUndefined();
  });
  it("uploading stores the data URI exactly and the row previews it", async () => {
    await upload("work", png());
    expect(localStorage.getItem("llmtelemetry.profileLogo.work")).toBe(FAKE_LOGO);
    expect(row("work").querySelector("img")!.getAttribute("src")).toBe(FAKE_LOGO);
    expect(row("work").querySelector(".setlogo-fallback")).toBeNull();
    expect(clearBtn("work")).toBeDefined();
    expect(localStorage.getItem("llmtelemetry.profileLogo.personal")).toBeNull();
  });
  it("Clear removes the override and restores the identical fallback", async () => {
    const before = row("work").querySelector(".setlogo-fallback")!.outerHTML;
    await upload("work", png());
    await act(async () => {
      clearBtn("work")!.click();
    });
    expect(localStorage.getItem("llmtelemetry.profileLogo.work")).toBeNull();
    expect(row("work").querySelector("img")).toBeNull();
    expect(row("work").querySelector(".setlogo-fallback")!.outerHTML).toBe(before);
  });
  it("the logo persists across a fresh mount against the same storage", async () => {
    await upload("work", png());
    act(() => root.unmount());
    host.remove();
    await mount();
    expect(row("work").querySelector("img")!.getAttribute("src")).toBe(FAKE_LOGO);
  });
  it("a file over the 200KB cap is refused", async () => {
    const big = new File([new Uint8Array(200 * 1024 + 1)], "big.png", { type: "image/png" });
    const el = fileInput("work");
    Object.defineProperty(el, "files", { value: [big], configurable: true });
    await act(async () => {
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(localStorage.getItem("llmtelemetry.profileLogo.work")).toBeNull();
    expect(host.textContent).toContain("200KB cap");
  });
  // skip-reason: no header profile tab chip in apps/web (tests/check_profile_logos.js)
  it.skip("the tab chip renders the uploaded logo as <img> and drops the default mark", () => {});
  // skip-reason: profileLogo/profileLogoSet/profileIconHtml are legacy globals with no Next equivalent (tests/check_profile_logos.js)
  it.skip("profileIconHtml('zz-empty-profile',18) returns the initial fallback marble", () => {});
});
