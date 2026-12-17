"""Exercise the public analytics API on the selected runtime backend."""

import tempfile
import time
import uuid
from pathlib import Path

from llm_telemetry.analytics_store import AnalyticsStore, EventSource, EventType, RawEvent


def test_analytics_store_round_trip():
    with tempfile.TemporaryDirectory() as directory:
        store = AnalyticsStore(Path(directory) / "analytics.db")
        session = f"scratch-{uuid.uuid4()}"
        stamp = time.time()
        event = RawEvent(EventSource.EXTERNAL, "scratch", session, stamp,
                         EventType.HEARTBEAT, {"ok": True})
        assert store.write_event(event) > 0
        assert store.write_event(event) == -1
        rows = store.get_raw_events(session_id=session)
        assert len(rows) == 1
        assert rows[0]["payload"] == {"ok": True}
        assert store.write_orchestration_edge(stamp, EventSource.EXTERNAL,
                                              "scratch", session, "target",
                                              triggered_agent_or_profile="target") > 0
        assert store.write_orchestration_edge(stamp, EventSource.EXTERNAL,
                                              "scratch", session, "target",
                                              triggered_agent_or_profile="target") == -1
        assert any(r["trigger_session_id"] == session
                   for r in store.get_orchestration_edges())
        assert store.get_statistics()["total_events"] >= 1
        store.close()
