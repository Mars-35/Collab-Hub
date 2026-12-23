import os
from dotenv import load_dotenv
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker

load_dotenv()


def normalize_database_url(url: str) -> str:
    """Normalize SQLite and cloud PostgreSQL URLs for SQLAlchemy 2.x."""
    cleaned = url.strip()
    if cleaned.startswith("sqlite+aiosqlite://"):
        return "sqlite://" + cleaned[len("sqlite+aiosqlite://"):]
    if cleaned.startswith("postgres://"):
        return "postgresql+psycopg2://" + cleaned[len("postgres://"):]
    if cleaned.startswith("postgresql://"):
        return "postgresql+psycopg2://" + cleaned[len("postgresql://"):]
    return cleaned


DATABASE_URL = normalize_database_url(
    os.getenv("DATABASE_URL", "sqlite:///./collabhub.db")
)

is_sqlite = DATABASE_URL.startswith("sqlite")
engine_kwargs = {
    "echo": False,
    "future": True,
    "pool_pre_ping": True,
}
if is_sqlite:
    engine_kwargs["connect_args"] = {"check_same_thread": False}
else:
    engine_kwargs["pool_recycle"] = 300

engine = create_engine(DATABASE_URL, **engine_kwargs)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
Base = declarative_base()


def init_db() -> None:
    from app import models  # noqa: F401 — register ORM models
    Base.metadata.create_all(bind=engine)
    try:
        insp = inspect(engine)
        if "users" in insp.get_table_names():
            cols = {c["name"] for c in insp.get_columns("users")}
            if "interests" not in cols:
                col_def = "JSONB DEFAULT '[]'::jsonb" if engine.dialect.name == "postgresql" else "TEXT DEFAULT '[]'"
                with engine.begin() as conn:
                    conn.execute(text(f"ALTER TABLE users ADD COLUMN interests {col_def};"))
    except Exception as e:
        print(f"Schema sync notice: {e}")
    label = "SQLite" if is_sqlite else engine.dialect.name
    print(f"Database initialized ({label}).")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
