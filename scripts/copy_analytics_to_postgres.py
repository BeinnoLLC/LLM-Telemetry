"""Copy a read-only SQLite analytics store to an empty PostgreSQL schema."""

import argparse
import sqlite3
import sys
from pathlib import Path

from psycopg import sql

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from llm_telemetry.analytics_postgres import Connection  # noqa: E402

TABLES = ("raw_events", "orchestration_edges")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    if not args.source.is_file():
        parser.error("source file does not exist")
    source = sqlite3.connect(f"file:{args.source.resolve()}?mode=ro", uri=True)
    source.execute("BEGIN")
    target = Connection()
    con = target.conn
    try:
        payload = {}
        for table in TABLES:
            fields = [row[1] for row in source.execute(f"PRAGMA table_info({table})")]
            pg_fields = [r["column_name"] for r in con.execute(
                "SELECT column_name FROM information_schema.columns "
                "WHERE table_schema=current_schema() AND table_name=%s ORDER BY ordinal_position",
                (table,),
            )]
            if fields != pg_fields:
                raise RuntimeError(f"schema mismatch in {table}")
            rows = [tuple(row) for row in source.execute(f"SELECT * FROM {table} ORDER BY 1")]
            if con.execute(sql.SQL("SELECT count(*) AS n FROM {}").format(sql.Identifier(table))).fetchone()["n"]:
                raise RuntimeError(f"destination {table} is not empty")
            payload[table] = (fields, rows)
        with con.transaction():
            for table, (fields, rows) in payload.items():
                statement = sql.SQL("INSERT INTO {} ({}) VALUES ({})").format(
                    sql.Identifier(table),
                    sql.SQL(", ").join(map(sql.Identifier, fields)),
                    sql.SQL(", ").join(sql.Placeholder() for _ in fields),
                )
                for row in rows:
                    con.execute(statement, row)
                copied = [tuple(r[f] for f in fields) for r in con.execute(
                    sql.SQL("SELECT * FROM {} ORDER BY 1").format(sql.Identifier(table))
                )]
                if copied != rows:
                    raise RuntimeError(f"content mismatch in {table}")
                max_id = max((r[0] for r in rows), default=0)
                con.execute("SELECT setval(pg_get_serial_sequence(%s, 'id'), %s, %s)",
                            (table, max(1, max_id), max_id > 0))
                print(f"{table}: {len(rows)} rows verified")
        con.commit()
    finally:
        source.close()
        target.close()


if __name__ == "__main__":
    main()
