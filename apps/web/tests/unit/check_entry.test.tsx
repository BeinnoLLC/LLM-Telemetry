// Legacy port: tests/check_entry.js (T-26 Run H, LLMTELEMET-297).
// Legacy assertions: 7. Ported: 4, skipped: 3.
// #116 removed the header Logs chip and the header Rates/costs.html link. In
// Next the chrome is AppShell (NavRail + <main>), with no separate header row;
// the shell outside the nav rail is the scope that replaces the header row.
// The 'l' shortcut and #drawer live tail are not ported, so those are skipped.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/home" }));

import AppShell from "@/components/AppShell";

const doc = document.implementation.createHTMLDocument("t");
doc.body.innerHTML = renderToStaticMarkup(<AppShell>{null}</AppShell>);
const shell = doc.querySelector(".app-shell")!;
// Header scope: everything in the shell except the nav rail (legitimate nav).
const header = [...shell.children].filter((el) => !el.classList.contains("nav-rail"));
const headerLinks = header.flatMap((el) => [...el.querySelectorAll("a")]);

describe("check_entry.js — header entry points", () => {
  it("header row located for scoping (the app shell)", () => {
    expect(shell).not.toBeNull();
  });
  it("header Logs chip REMOVED (#116)", () => {
    expect(doc.getElementById("logbtn2")).toBeNull();
  });
  it("no header costs.html link (page deleted — Rates lives in-app)", () => {
    expect(headerLinks.some((a) => a.getAttribute("href") === "costs.html")).toBe(false);
    expect(doc.querySelector('a[href="costs.html"]')).toBeNull();
  });
  it("no Rates control anywhere in the header", () => {
    expect(headerLinks.every((a) => !/^\$?\s*Rates/.test((a.textContent || "").trim()))).toBe(true);
  });
  // skip-reason: no 'l' shortcut or #drawer live tail in apps/web (tests/check_entry.js)
  it.skip("keyboard shortcut OPENS drawer", () => {});
  // skip-reason: no 'l' shortcut or #drawer live tail in apps/web (tests/check_entry.js)
  it.skip("keyboard shortcut toggles closed", () => {});
  // skip-reason: no #drawer/#dbody event list in apps/web (tests/check_entry.js)
  it.skip("drawer has events", () => {});
});
