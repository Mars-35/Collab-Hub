from contextlib import asynccontextmanager
from pathlib import Path
import socket
import subprocess
import sys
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
from app.routers import chat_router, notification_router, resume_router
from app.seed import seed_database

FRONTEND_DIR = Path(__file__).resolve().parent.parent.parent / "frontend"
STREAMLIT_APP = Path(__file__).resolve().parent.parent / "assistant_streamlit.py"
STREAMLIT_PORT = 8501


def _port_in_use(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.2)
        return s.connect_ex(("127.0.0.1", port)) == 0


def _start_streamlit():
    if not STREAMLIT_APP.exists() or _port_in_use(STREAMLIT_PORT):
        return None
    cmd = [
        sys.executable, "-m", "streamlit", "run", str(STREAMLIT_APP),
        "--server.address", "127.0.0.1",
        "--server.port", str(STREAMLIT_PORT),
        "--server.headless", "true",
        "--server.enableCORS", "false",
        "--server.enableXsrfProtection", "false",
    ]
    return subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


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

    st_proc = _start_streamlit()
    try:
        yield
    finally:
        if st_proc and st_proc.poll() is None:
            st_proc.terminate()
            try:
                st_proc.wait(timeout=5)
            except Exception:
                st_proc.kill()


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
app.include_router(notification_router.router)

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
