// Legacy port: tests/check_lnmodal_close.js (T-26 Run H, LLMTELEMET-297).
// Closing the modal (close callback and Esc) must not throw, must release the
// focus trap, restore aria-hidden and return focus to the opener. #lnmodal is
// not ported (TranscriptModal.tsx:126 notes T-22 owns it), so the contract is
// asserted on the Next overlay that uses the same trap: TranscriptModal via
// lib/sessions-logs/use-overlay-focus. Skipped: "built page defines
// lnTipHide" (legacy global, no Next equivalent).
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { loadMock } = vi.hoisted(() => ({ loadMock: vi.fn() }));
vi.mock("../../lib/sessions-logs/load", () => ({ loadTranscript: loadMock }));

import TranscriptModal from "../../components/sessions-logs/TranscriptModal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const session = { id: "sess_sample_slow1", profile: "work", title: "Migrate billing" };

beforeEach(() => {
  loadMock.mockReset();
  loadMock.mockResolvedValue([]);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.getElementById("lnopener")?.remove();
});

async function scenario(close: (onClose: () => void) => void) {
  const errors: string[] = [];
  const onErr = (e: ErrorEvent) => errors.push(e.message);
  window.addEventListener("error", onErr);
  const opener = document.createElement("button");
  opener.id = "lnopener";
  document.body.appendChild(opener);
  opener.focus();
  let current: typeof session | null = session;
  const onClose = vi.fn(() => {
    current = null;
    act(() => root.render(createElement(TranscriptModal, { session: current, onClose })));
  });
  await act(async () => {
    root.render(createElement(TranscriptModal, { session: current, onClose }));
    await Promise.resolve();
  });
  const modal = document.getElementById("tmodal") as HTMLElement;
  expect(modal.classList.contains("open")).toBe(true);
  expect(modal.getAttribute("aria-hidden")).toBe("false"); // trap active
  close(onClose);
  await act(async () => { await Promise.resolve(); });
  window.removeEventListener("error", onErr);
  expect(errors).toEqual([]);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(modal.classList.contains("open")).toBe(false);
  expect(modal.getAttribute("aria-hidden")).toBe("true");
  expect(document.activeElement).toBe(opener);
  // trap released: Esc after close does not re-invoke the close handler
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  expect(onClose).toHaveBeenCalledTimes(1);
}

describe("check_lnmodal_close", () => {
  it("close callback closes cleanly", async () => {
    await scenario((onClose) => onClose());
  });
  it("Esc closes cleanly", async () => {
    await scenario(() =>
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  });
  // skip-reason: tests/check_lnmodal_close.js lnTipHide is a dashboard.html global with no Next equivalent
  it.skip("the built page defines lnTipHide — legacy dashboard.html global; no Next equivalent (tests/check_lnmodal_close.js)", () => {});
});
