"""Copy a SQLite snapshot into an empty PostgreSQL database and verify row counts.

The SQLite connection is read only. This creates a portable data snapshot; app
schema constraints and indexes must be installed separately before cutover.
"""

import argparse
import csv
import os
import sqlite3
import subprocess
from pathlib import Path


def quote(identifier):
    return '"' + identifier.replace('"', '""') + '"'


def run(sql, env, stdin=None):
    process = subprocess.run(
        ["psql", "-X", "-A", "-t", "-q", "-v", "ON_ERROR_STOP=1", "-c", sql],
        input=stdin, text=True, capture_output=True, env=env,
    )
    if process.returncode:
        raise RuntimeError("PostgreSQL command failed; diagnostic output suppressed to protect data")
    return process.stdout.strip()


def pg_type(declaration):
    declaration = declaration.upper()
    if "INT" in declaration:
        return "bigint"
    if any(part in declaration for part in ("REAL", "FLOA", "DOUB", "NUMERIC", "DECIMAL")):
        return "double precision"
    if "BLOB" in declaration:
        return "bytea"
    return "text"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--database", required=True)
    parser.add_argument("--role", required=True)
    parser.add_argument("--password-file", type=Path, required=True)
    args = parser.parse_args()
    if not args.source.is_file():
        parser.error("SQLite source does not exist")
    if args.password_file.stat().st_mode & 0o077:
        parser.error("password file must have mode 600")
    env = dict(os.environ, PGPASSWORD=args.password_file.read_text().strip(),
               PGHOST="127.0.0.1", PGPORT="55440", PGUSER=args.role,
               PGDATABASE=args.database)
    source = sqlite3.connect(f"file:{args.source.resolve()}?mode=ro", uri=True)
    source.execute("BEGIN")
    tables = [row[0] for row in source.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
    )]
    if not tables:
        raise RuntimeError("source has no application tables")
    existing = run("SELECT count(*) FROM information_schema.tables WHERE table_schema='public'", env)
    if existing != "0":
        raise RuntimeError("destination must have an empty public schema")
    for table in tables:
        columns = list(source.execute(f"PRAGMA table_info({quote(table)})"))
        definitions = [f"{quote(c[1])} {pg_type(c[2])}" for c in columns]
        primary = [c[1] for c in sorted(columns, key=lambda c: c[5]) if c[5]]
        if primary:
            definitions.append("PRIMARY KEY (" + ", ".join(map(quote, primary)) + ")")
        run(f"CREATE TABLE {quote(table)} (" + ", ".join(definitions) + ")", env)
        names = ", ".join(quote(c[1]) for c in columns)
        copy = f"COPY {quote(table)} ({names}) FROM STDIN WITH (FORMAT csv, NULL '\\N')"
        process = subprocess.Popen(
            ["psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-c", copy],
            stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL, text=True, env=env,
        )
        assert process.stdin is not None
        writer = csv.writer(process.stdin, lineterminator="\n")
        source_count = 0
        for row in source.execute(f"SELECT * FROM {quote(table)}"):
            writer.writerow(["\\N" if value is None else "\\x" + value.hex()
                             if isinstance(value, bytes) else value for value in row])
            source_count += 1
        process.stdin.close()
        if process.wait():
            raise RuntimeError(f"COPY failed for {table}; output suppressed to protect data")
        target_count = int(run(f"SELECT count(*) FROM {quote(table)}", env))
        if target_count != source_count:
            raise RuntimeError(f"row-count mismatch for {table}: {source_count} vs {target_count}")
        print(f"{table}: {source_count} rows verified")
    source.close()


if __name__ == "__main__":
    main()
