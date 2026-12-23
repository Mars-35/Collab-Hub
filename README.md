# ⚡ CollabHub - AI-Augmented Student Teammate Platform

CollabHub is a modern full-stack platform designed for student teammate discovery, project collaboration, AI-powered portfolio semantic matching, proof-of-work skill endorsements, and recruiter scouting.

---

## 🏗️ Architecture & Tech Stack

- **Backend Framework**: **Python with FastAPI** (ASGI, low-latency async API)
- **Database & Vector Layer**: **PostgreSQL + `pgvector`** (Relational tables + 128-D vector embeddings for cosine distance RAG matching)
- **Frontend Framework**: **React + Vite + Tailwind CSS** (Cyber-gold dark glassmorphic UI)
- **AI Matching Layer**: OpenAI API + Dense Vector Embedding Fallback Engine
- **Authentication**: JWT Auth with mandatory `.edu` domain verification for student signups
- **Verification Engine**: Proof-of-Work skill endorsements strictly locked until shared project completion

---

## 📁 Repository Structure

```
CollabHub-Complete/
├── server_fastapi/              # Python FastAPI Backend Engine
│   ├── app/
│   │   ├── main.py              # Application entrypoint & CORS
│   │   ├── database.py          # SQLAlchemy Async Engine (SQLite / PostgreSQL pgvector)
│   │   ├── models.py            # User, Project, Endorsement, Message models
│   │   ├── schemas.py           # Pydantic validation schemas
│   │   ├── auth.py              # JWT & .edu email validation logic
│   │   ├── vector_engine.py     # 128-D vector embedding cosine matchmaker
│   │   ├── cloud_storage.py    # AWS S3 / Supabase Cloud Storage integration
│   │   ├── seed.py              # Lifespan database seeder (50+ profiles)
│   │   └── routers/             # API Routes (auth, users, projects, matchmaker, recruiter)
│   ├── tests/
│   │   └── test_fastapi.py      # Pytest automated test suite
│   ├── .env.example             # Environment variables template
│   └── requirements.txt         # Python package dependencies
│
├── client_app/                  # React + Vite + Tailwind CSS Frontend
│   ├── src/
│   │   ├── components/          # Navbar, AuthModal, Dashboard, Matchmaker, Projects, etc.
│   │   ├── App.jsx              # Main React Application
│   │   └── index.css            # Glassmorphism dark styling & Tailwind CSS
│   ├── package.json
│   └── vite.config.js
│
└── README.md                    # Project documentation
```

---

## 🚀 How to Run Locally

### 1. Start Python FastAPI Backend
```bash
cd server_fastapi
python3 -m venv venv
source venv/bin/activate    # On Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --port 8000 --reload
```
> FastAPI will run live at `http://localhost:8000/` and interactive docs at `http://localhost:8000/docs`.

### 2. Start React Frontend
```bash
cd client_app
npm install
npm run dev
```
> Frontend will run live at `http://localhost:5173/`.

---

## ☁️ Cloud Deployment Configuration

### 1. PostgreSQL with `pgvector` (Supabase / Neon / AWS RDS)
Set `DATABASE_URL` in `server_fastapi/.env`:
```env
DATABASE_URL=postgresql://postgres.xxx:password@aws-0-us-east-1.pooler.supabase.com:6543/postgres
```

### 2. Cloud Object Storage (AWS S3)
Set AWS S3 bucket credentials in `server_fastapi/.env`:
```env
AWS_ACCESS_KEY_ID=your_key
AWS_SECRET_ACCESS_KEY=your_secret
AWS_REGION=us-east-1
S3_BUCKET_NAME=collabhub-cloud-storage
```

---

## 📤 How to Upload Directly to GitHub

In your terminal at `/Users/manishreddy/CollabHub-Complete`:

```bash
git init
git add .
git commit -m "Initial commit: Complete CollabHub AI-Augmented Platform"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/CollabHub-Complete.git
git push -u origin main
```
