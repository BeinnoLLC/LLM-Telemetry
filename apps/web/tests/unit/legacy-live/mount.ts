// T-26 Run C (LLMTELEMET-297): shared jsdom mount for the live/queue legacy
// ports. useLiveHome only needs EventSource for I/O, so it is stubbed; the
// snapshot passed in is what the component renders (no network, no demo data).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { act, createElement, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { vi } from "vitest";

import type { HomeSnapshot, JsonRecord } from "../../../lib/home-board/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class StubEventSource {
  onerror: ((event: Event) => void) | null = null;
  addEventListener(): void {}
  close(): void {}
}

/** Repository root (apps/web/tests/unit/legacy-live -> repo). */
export const REPO = dirname(dirname(dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url)))))));
export const readRepo = (rel: string): string => readFileSync(join(REPO, rel), "utf8");
export const fixtureLive = (): JsonRecord =>
  JSON.parse(readRepo("examples/reports/live-data.json")) as JsonRecord;

export const snap = (
  live: Partial<NonNullable<HomeSnapshot["live"]>>,
  analytics: HomeSnapshot["analytics"] = null,
): HomeSnapshot => ({
  analytics,
  live: { profiles: {}, ...live },
  router: null,
  quota: null,
});

export interface Mounted {
  host: HTMLDivElement;
  render: (snapshot: HomeSnapshot, name?: string) => void;
  unmount: () => void;
}

export function mounter<P extends { initial: HomeSnapshot; name: string }>(
  Component: ComponentType<P>,
  extra: Omit<P, "initial" | "name"> = {} as Omit<P, "initial" | "name">,
): Mounted {
  vi.stubGlobal("EventSource", StubEventSource);
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root: Root = createRoot(host);
  // useLiveHome seeds its state from `initial` once (later data arrives over
  // SSE), so every paint is a fresh mount, like a new poll result.
  let paints = 0;
  return {
    host,
    render(snapshot, name = "All") {
      paints++;
      act(() => {
        root.render(createElement(Component, { ...extra, key: paints, initial: snapshot, name } as unknown as P));
      });
    },
    unmount() {
      act(() => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    },
  };
}
