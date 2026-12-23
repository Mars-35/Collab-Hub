from contextlib import asynccontextmanager
from pathlib import Path
import time

from fastapi.responses import JSONResponse

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.database import SessionLocal, init_db
from app.routers import (
    auth_router,
    endorsement_router,
    matchmaker_router,
    message_router,
    project_router,
    recruiter_router,
    user_router,
)
from app.routers import chat_router, resume_router
from app.seed import seed_database

FRONTEND_DIR = Path(__file__).resolve().parent.parent.parent / "frontend"


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        seed_database(db)
    except Exception as e:
        print(f"Seeder notice: {e}")
    finally:
        db.close()
    yield


app = FastAPI(
    title="CollabHub — GenAI & Agentic Teammate Platform",
    description=(
        "FastAPI + SQLAlchemy (SQLite / Neon PostgreSQL) + ChromaDB Vector Search "
        "+ LangChain RAG Matchmaker + LangGraph Team-Builder Agent + Guardrails."
    ),
    version="3.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router.router)
app.include_router(user_router.router)
app.include_router(project_router.router)
app.include_router(endorsement_router.router)
app.include_router(matchmaker_router.router)
app.include_router(recruiter_router.router)
app.include_router(message_router.router)
app.include_router(chat_router.router)
app.include_router(resume_router.router)

_hits: dict = {}


@app.middleware("http")
async def rate_limit(request, call_next):
    """30 requests a minute per client on the costly endpoints (single process only)."""
    if request.url.path.startswith(("/api/chat", "/api/matchmaker", "/api/resume")):
        key, now = request.client.host, time.monotonic()
        recent = [t for t in _hits.get(key, []) if now - t < 60]
        if len(recent) >= 30:
            return JSONResponse({"detail": "Too many requests. Try again in a minute."}, status_code=429)
        _hits[key] = [*recent, now]
    return await call_next(request)


@app.get("/api/health")
def health():
    return {
        "status": "online",
        "platform": "CollabHub GenAI & Agentic Platform",
        "vector_store": "ChromaDB (all-MiniLM-L6-v2, 384-D)",
        "agent": "LangGraph 4-Node Team Builder",
        "docs_url": "/docs",
    }


if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)
