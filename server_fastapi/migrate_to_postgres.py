"""One-shot idempotent migration: local SQLite (collabhub.db) -> PostgreSQL (DATABASE_URL).

Usage:
  cd server_fastapi && .venv311/bin/python migrate_to_postgres.py

Leaves collabhub.db untouched as a local backup.
"""
from __future__ import annotations

from pathlib import Path
from sqlalchemy import create_engine, inspect, select, text
from sqlalchemy.orm import sessionmaker

from app.database import Base, engine as pg_engine, init_db
from app.models import Endorsement, JoinRequest, Message, Notification, Project, User

SQLITE_PATH = Path(__file__).resolve().parent / "collabhub.db"
MODELS_IN_ORDER = [User, Project, Endorsement, Message, JoinRequest, Notification]


def sync_sequence(conn, table_name: str, pk_col: str = "id") -> None:
    seq_name = conn.execute(
        text("SELECT pg_get_serial_sequence(:tbl, :col)"),
        {"tbl": table_name, "col": pk_col},
    ).scalar()
    if not seq_name:
        return
    max_id = conn.execute(text(f'SELECT COALESCE(MAX("{pk_col}"), 0) FROM "{table_name}"')).scalar()
    if max_id and max_id > 0:
        conn.execute(text("SELECT setval(:seq, :val, true)"), {"seq": seq_name, "val": int(max_id)})
    else:
        conn.execute(text("SELECT setval(:seq, 1, false)"), {"seq": seq_name})


def main() -> None:
    if pg_engine.dialect.name != "postgresql":
        raise SystemExit(
            f"Expected PostgreSQL DATABASE_URL in .env, got dialect={pg_engine.dialect.name!r}."
        )
    if not SQLITE_PATH.exists():
        raise SystemExit(f"Source SQLite database not found: {SQLITE_PATH}")

    existing_tables = sorted(inspect(pg_engine).get_table_names())
    print(f"Existing tables in PostgreSQL before init: {existing_tables}")

    init_db()

    sq_engine = create_engine(f"sqlite:///{SQLITE_PATH}", future=True)
    SqSession = sessionmaker(bind=sq_engine, future=True)
    PgSession = sessionmaker(bind=pg_engine, future=True)

    with SqSession() as sq, PgSession() as pg:
        print("\nMigrating tables (idempotent by primary key):")
        for model in MODELS_IN_ORDER:
            tbl = model.__tablename__
            cols = [c.name for c in model.__table__.columns]
            rows = sq.execute(select(model)).scalars().all()
            existing_ids = set(pg.execute(select(model.id)).scalars().all())

            inserted = 0
            for r in rows:
                if r.id in existing_ids:
                    continue
                payload = {c: getattr(r, c) for c in cols}
                pg.add(model(**payload))
                inserted += 1

            pg.commit()
            with pg_engine.begin() as conn:
                sync_sequence(conn, tbl, "id")

            pg_count = pg.execute(select(text("COUNT(*)")).select_from(model.__table__)).scalar()
            print(f"  {tbl:15s} sqlite={len(rows):4d}  inserted={inserted:4d}  postgres={pg_count:4d}")

    print("\nMigration complete and PostgreSQL sequences synced.")
    print(f"Local backup kept untouched at: {SQLITE_PATH}")


if __name__ == "__main__":
    main()
