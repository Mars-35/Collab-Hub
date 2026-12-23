import os
from dotenv import load_dotenv
from sqlalchemy import create_engine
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
    label = "SQLite" if is_sqlite else engine.dialect.name
    print(f"Database initialized ({label}).")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
