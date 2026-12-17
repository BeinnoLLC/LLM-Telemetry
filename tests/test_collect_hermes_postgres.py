from llm_telemetry import collect_hermes_profiles as c


def test_schema_names_match_hermes():
    assert c.hermes_schema_for_profile("default") == "h_state"
    assert c.hermes_schema_for_profile("acasia-jarvis") == "h_profiles_acasia_jarvis_state"


def test_profile_name_from_schema():
    assert c._profile_name_for_schema("h_state") == "default"
    assert c._profile_name_for_schema("h_profiles_horus_brain_state") == "horus_brain"


def test_ingest_prefers_postgres_and_falls_back_to_sqlite(monkeypatch, tmp_path):
    class Store:
        def __init__(self): self.events = []
        def write_event(self, e): self.events.append(e); return len(self.events)
        def write_orchestration_edge(self, **kw): pass

    row = {"id": "s1", "started_at": 1797536004.0, "model": "m", "billing_provider": "p"}
    seen = []
    monkeypatch.setattr(c, "discover_hermes_profiles", lambda: [("pg-prof", tmp_path / "a"), ("lonely", tmp_path / "b")])
    monkeypatch.setattr(c, "connect_hermes_postgres", lambda: type("C", (), {"close": lambda s: None})())
    monkeypatch.setattr(c, "discover_postgres_profiles", lambda conn: {"pg_prof": "h_profiles_pg_prof_state"})
    monkeypatch.setattr(c, "_pg_rows", lambda conn, schema: [row])
    monkeypatch.setattr(c, "_PgCursor", lambda conn, schema: type("Cur", (), {"execute": lambda s, *a: s, "fetchall": lambda s: []})())
    monkeypatch.setattr(c, "_ingest_sqlite_profile", lambda store, name, path: seen.append(name) or 0)
    store = Store()
    assert c.ingest_hermes_profiles(store) == 1
    assert store.events[0].profile_or_agent == "pg-prof"
    assert seen == ["lonely"]
