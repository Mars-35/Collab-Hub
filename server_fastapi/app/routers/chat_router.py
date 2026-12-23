"""Teammate-finder chatbot: extract skills, retrieve students, explain matches."""
import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import get_optional_user
from app import ingestion
from app.database import get_db
from app.guardrails import check_message_safety
from app.models import User
from app.routers.matchmaker_router import _load_candidates_by_id
from app.vector_engine import search_similar_students

router = APIRouter(prefix="/api/chat", tags=["Teammate Chatbot"])

ALIASES = {"reactjs": "react", "react.js": "react", "postgres": "postgresql",
           "ml": "machine learning", "k8s": "kubernetes"}
LIKE_ME = re.compile(r"\b(like me|like-minded|like minded|similar to me|my skills|my interests)\b", re.I)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=500)
    history: list[str] = Field(default_factory=list, max_length=6)  # earlier user messages


def extract_skills(text: str, vocabulary: list[str]) -> list[str]:
    low = text.lower()
    for alias, real in ALIASES.items():
        low = re.sub(rf"(?<!\w){re.escape(alias)}(?!\w)", real, low)
    return [s for s in vocabulary if re.search(rf"(?<!\w){re.escape(s.lower())}(?!\w)", low)]


@router.post("")
def chat(req: ChatRequest, db: Session = Depends(get_db),
         user: Optional[User] = Depends(get_optional_user)):
    safe, reason = check_message_safety(req.message)
    if not safe:
        raise HTTPException(status_code=400, detail=reason)

    candidates = _load_candidates_by_id(db)
    if user:
        candidates.pop(user.id, None)
    vocabulary = sorted({s for c in candidates.values() for s in c["skills"]})
    text = " ".join([*[h[:500] for h in req.history], req.message])
    skills = extract_skills(text, vocabulary)
    query = text

    if LIKE_ME.search(req.message):
        if not user:
            return {"reply": "Sign in so I can compare others with your profile.", "matches": []}
        skills = sorted(set(skills) | set(user.skills or []))
        query = f"{text} {user.bio or ''}"

    if not skills and len(req.message.split()) < 4:
        return {"reply": "What would you like to build, or which skills should your teammate have?",
                "matches": []}

    ranked, _ = search_similar_students(query, skills, candidates, top_k=3)
    matches = []
    for item in ranked:
        c, shared = item["candidate"], item["skill_overlap"]
        why = f"Shares {', '.join(shared)}" if shared else "Profile is close to your description"
        if c["verified_endorsements"]:
            why += f"; peer-verified in {', '.join(c['verified_endorsements'])}"
        proof = ingestion.evidence(c["user_id"], shared) if user and shared else ""
        matches.append({"evidence": proof,"user_id": c["user_id"], "full_name": c["full_name"], "major": c["major"],
                        "university": c["university"], "availability": c["availability"], "why": why})
    reply = "Here are the closest matches. Add more detail to narrow them." if matches else "I found no matches yet. Try naming a skill."
    return {"reply": reply, "matches": matches}
