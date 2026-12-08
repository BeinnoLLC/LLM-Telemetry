// Review round 2 (PR #325) N3: the e2e fixture raises the stream cap above
// every spec's concurrency (LLM_TELEMETRY_STREAM_CAP=64), so the designed
// cap-shed path lost its e2e coverage. This suite pins it at the unit level:
// the shed 503 + Retry-After, the warm-up 503 releasing its slot, and the
// request.signal abort releasing too (the T-25 hardening in lib/live-feed).
import { describe, expect, it } from "vitest";

import { StreamCap } from "../../lib/live-feed/cap";
import { handleStream } from "../../lib/live-feed/http";
import type { LiveFeed } from "../../lib/live-feed/feed";

function stubFeed(ready: boolean, snapshot: null = null): LiveFeed {
  return {
    waitReady: async () => ready,
    snapshot: () => snapshot,
    since: () => null,
    waitAfter: async () => ({ frames: [], snap: null }),
  } as unknown as LiveFeed;
}

const cfg = { maxStreams: 8, heartbeatS: 15, idleCloseS: 600, readyWaitS: 20 };

function streamRequest(): { request: Request; abort: () => void } {
  const controller = new AbortController();
  return {
    request: new Request("http://x/api/events/stream", {
      signal: controller.signal,
    }),
    abort: () => controller.abort(),
  };
}

describe("live feed stream cap", () => {
  it("sheds the 9th stream with 503 + Retry-After and no slot churn", async () => {
    const cap = new StreamCap(8);
    for (let i = 0; i < 8; i += 1) expect(cap.acquire()).toBe(true);
    const { request } = streamRequest();
    const res = await handleStream(
      stubFeed(true),
      request,
      new URL(request.url),
      cap,
      cfg,
    );
    expect(res.status).toBe(503);
    expect(res.headers.get("Retry-After")).toBe("5");
    expect(await res.json()).toEqual({ error: "too many event streams" });
    expect(cap.active).toBe(8);
  });

  it("releases the slot when the feed is still warming up", async () => {
    const cap = new StreamCap(8);
    const { request } = streamRequest();
    const res = await handleStream(
      stubFeed(false),
      request,
      new URL(request.url),
      cap,
      { ...cfg, readyWaitS: 0 },
    );
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "events feed warming up" });
    // The warming-up shed must hand the slot back, not park it.
    expect(cap.active).toBe(0);
  });

  it("releases the slot on the request.signal abort", async () => {
    const cap = new StreamCap(8);
    const { request, abort } = streamRequest();
    const res = await handleStream(
      // Ready but empty: the stream's first write errors out and the
      // finally-block frees the slot; the signal listener must not be the
      // only thing standing between a parked socket and a leaked slot.
      stubFeed(true),
      request,
      new URL(request.url),
      cap,
      cfg,
    );
    expect(res.status).toBe(200);
    abort();
    await new Promise((ok) => setTimeout(ok, 50));
    expect(cap.active).toBe(0);
  });
});
