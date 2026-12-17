import { expect, test } from "vitest";
import { AnalyticsStore, EventSource, EventType } from "../../src/analyticsStore.js";
import { PgSync } from "../../src/pgSync.js";

test("Node analytics store writes, reads, and deduplicates in PostgreSQL", () => {
  if (process.env["LLM_TELEMETRY_BACKEND"] !== "postgres" ||
      process.env["LLM_TELEMETRY_PG_DATABASE"] !== "llm_telemetry_test") return;
  const store = new AnalyticsStore();
  const marker = `node-pg-test-${crypto.randomUUID()}`;
  const event = {
    source: EventSource.EXTERNAL,
    profile_or_agent: marker,
    session_id: marker,
    timestamp: Date.now() / 1000,
    event_type: EventType.HEARTBEAT,
    payload: { marker },
  };
  try {
    const id = store.writeEvent(event);
    expect(id).toBeGreaterThan(0);
    expect(store.writeEvent(event)).toBe(-1);
    expect(store.getRawEvents(EventSource.EXTERNAL, marker)[0]?.payload).toEqual({ marker });
    const edgeId = store.writeOrchestrationEdge(event.timestamp, EventSource.EXTERNAL, marker, marker, marker, marker);
    expect(edgeId).toBeGreaterThan(0);
    expect(store.writeOrchestrationEdge(event.timestamp, EventSource.EXTERNAL, marker, marker, marker, marker)).toBe(-1);
    expect(store.getOrchestrationEdges(EventSource.EXTERNAL, marker)).toHaveLength(1);
    expect(store.getStatistics().events_by_source["external"]).toBeGreaterThan(0);
  } finally {
    store.close();
    const pg = new PgSync();
    pg.prepare("DELETE FROM raw_events WHERE profile_or_agent = ?").run(marker);
    pg.prepare("DELETE FROM orchestration_edges WHERE trigger_profile_or_agent = ?").run(marker);
    pg.close();
  }
});
