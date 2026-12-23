from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app import ingestion
from app.auth import get_current_user
from app.database import get_db
from app.models import User
from app.vector_engine import upsert_student_vector

router = APIRouter(prefix="/api/resume", tags=["Resume"])


class Confirm(BaseModel):
    skills: list[str] = Field(..., max_length=40)


@router.post("")
def upload(file: UploadFile = File(...), user: User = Depends(get_current_user),
           db: Session = Depends(get_db)):
    data = file.file.read(2_000_001)
    if len(data) > 2_000_000 or not data.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="Upload a PDF under 2 MB.")
    try:
        chunks = ingestion.read_pdf(data)
    except Exception:
        raise HTTPException(status_code=400, detail="Could not read that PDF.")
    if not chunks:
        raise HTTPException(status_code=400, detail="No text found in that PDF.")
    ingestion.store(user.id, chunks)
    vocabulary = sorted({s for u in db.query(User).filter(User.role != "recruiter") for s in u.skills or []})
    return {"suggested": ingestion.suggest_skills(chunks, vocabulary)}


@router.post("/confirm")
def confirm(body: Confirm, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.skills = list(dict.fromkeys([*(user.skills or []), *[s[:50] for s in body.skills]]))
    db.commit()
    upsert_student_vector({k: getattr(user, k) for k in
                           ("id", "full_name", "major", "university", "skills", "availability", "bio")})
    return {"skills": user.skills}
