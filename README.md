# ⚡ CollabHub — Build Together

CollabHub is a full-stack team-building platform for students, recent graduates, job seekers, professionals, independent builders, and recruiters. Users discover teammates with matching skills and interests, collaborate on projects, earn Proof-of-Work skill endorsements, track leaderboard rankings, and chat with a live multi-provider AI Assistant.

---

## Screenshots

### Dashboard
![CollabHub Dashboard](docs/screenshots/01-dashboard.png)

### Find Teammates (Smart Match)
![Find Teammates Smart Match](docs/screenshots/02-find-teammates.png)

### Community Leaderboard
![Community Leaderboard](docs/screenshots/03-leaderboard.png)

### Projects Board
![Projects Board](docs/screenshots/04-projects.png)

### AI Assistant (Embedded Streamlit + LangChain)
![Streamlit AI Assistant with Temperature Slider](docs/screenshots/05-ai-assistant-streamlit.png)

### Profile & Settings
![Profile and Settings Modal](docs/screenshots/06-profile-settings.png)

---

## Key Features

- **Dashboard**: Live platform stats, top verified builders, quick actions, and PDF resume skill import.
- **Find Teammates**:
  - **Smart Match**: Semantic vector matching (`all-MiniLM-L6-v2` 384-D embeddings in ChromaDB) blended with exact skill overlap and verified endorsement boosts, plus grounded RAG fit summaries.
  - **Auto Team Builder**: 4-node **LangGraph** workflow (`parse_project` → `search_candidates` → `verify_and_rank` → conditional retry → `draft_team_plan`) that assembles a balanced squad, identifies skill gaps, and drafts an invite message.
  - **Human-in-the-Loop Team Review**: LangGraph `interrupt()` / `Command` flow (`/api/matchmaker/review`) to swap only rejected team slots.
- **Projects**: Create/filter projects, request to join, approve/decline requests, update status, and automatically notify matching builders.
- **Proof-of-Work Endorsements**: Strictly locked until a shared project is marked `Completed`.
- **Leaderboard & Recruiter Scout**: Users see a ranked Proof-of-Work leaderboard (`+15` completed build, `+10` endorsement, `+3` active project); recruiters access a filtered Talent Scout view with masked emails.
- **Notifications & Team Invites**: Bell popover (`All`, `Invites`, `Matches`) with real Accept/Decline invite actions.
- **Profile & Settings**: View any builder's profile card with color-coded role badges and edit your own profile (`PUT /api/users/profile`).
- **Live AI Assistant (BYOK)**: Embedded **Streamlit + LangChain** tab (`assistant_streamlit.py`) and floating drawer (`POST /api/chat/ask`) supporting Groq, OpenAI, Google Gemini, OpenRouter, Ollama (local), and custom OpenAI-compatible URLs with streaming, temperature control (`0.0`–`2.0`), SSRF protection, and a shared CollabHub system prompt. API keys stay strictly in browser session memory and are never stored or logged.
- **Guardrails & Security**: Toxicity, spam, prompt-injection, and link-count checks; PDF contact redaction; output grounding verification; email masking; and `30 req/min` rate limiting on AI/matchmaker/resume endpoints.

---

## Architecture

- **Backend**: Python 3.11, FastAPI, SQLAlchemy (SQLite by default, Neon/PostgreSQL-ready via `DATABASE_URL`)
- **Vector Store**: Persistent ChromaDB (`all-MiniLM-L6-v2`, 384-D local ONNX embeddings)
- **Retrieval & Evaluation**: BM25Plus + Reciprocal Rank Fusion + `fastembed` cross-encoder reranker (`app/retrieval.py`), plus offline benchmarks in `server_fastapi/eval/`
- **GenAI / Agents**: LangChain (`ChatOpenAI`, structured outputs, streaming) & LangGraph
- **Frontend**: Plain HTML/CSS/JS (`frontend/`) served directly by FastAPI
- **Embedded Assistant**: Streamlit + LangChain (`server_fastapi/assistant_streamlit.py`), auto-started by FastAPI on port `8501`

---

## Quick Start (One Command)

```bash
cd server_fastapi
python3.11 -m venv .venv311
source .venv311/bin/activate        # Windows: .venv311\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                # Optional: edit DATABASE_URL or LLM_API_KEY
python -m app.main
```

- **App UI**: `http://127.0.0.1:8000`
- **API Docs**: `http://127.0.0.1:8000/docs`
- **Embedded AI Assistant**: `http://127.0.0.1:8501` (auto-started with FastAPI)

### Demo Accounts
- **User**: `alex.chen@mit.edu` / `password123`
- **Recruiter**: `recruiter@techscout.com` / `recruiter123`

---

## Database Configuration

By default, CollabHub creates a local SQLite database (`server_fastapi/collabhub.db`) with demo seed data — zero external setup required.

To use **PostgreSQL** (Neon, Supabase, AWS RDS):
1. Set `DATABASE_URL` in `server_fastapi/.env`:
   ```env
   DATABASE_URL=postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require
   ```
2. Run the app (tables auto-create), or migrate existing SQLite rows with:
   ```bash
   python migrate_to_postgres.py
   ```

---

## Tests & Benchmarks

```bash
cd server_fastapi
pytest -v
python -m eval.eval_guardrails
python -m eval.eval_matchmaker
```

---

## Repository Layout

```text
├── frontend/                     # Active HTML/CSS/JS frontend (served by FastAPI)
├── server_fastapi/
│   ├── app/
│   │   ├── main.py               # FastAPI entrypoint + auto-starts Streamlit
│   │   ├── database.py           # SQLAlchemy engine (SQLite / PostgreSQL)
│   │   ├── models.py             # ORM models (users, projects, endorsements, etc.)
│   │   ├── vector_engine.py      # ChromaDB 384-D semantic search
│   │   ├── retrieval.py          # BM25Plus + RRF + cross-encoder reranking
│   │   ├── rag_matchmaker.py     # Grounded RAG explanations
│   │   ├── team_agent.py         # LangGraph 4-node team builder
│   │   ├── team_review.py        # LangGraph human-in-the-loop review
│   │   ├── ingestion.py          # PDF resume ingestion & redaction
│   │   ├── guardrails.py         # Safety, injection, grounding & email masking
│   │   ├── prompts.py            # Shared AI Assistant system prompt
│   │   └── routers/              # REST API routes
│   ├── assistant_streamlit.py    # Embedded Streamlit + LangChain AI Assistant
│   ├── migrate_to_postgres.py    # Idempotent SQLite -> PostgreSQL migrator
│   ├── eval/                     # Retrieval & guardrail evaluation suites
│   ├── tests/                    # Automated pytest suite
│   ├── .env.example              # Safe environment template
│   └── requirements.txt          # Python dependencies
├── Dockerfile
└── .github/workflows/ci.yml
```
