from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.guardrails import mask_email
from app.models import Endorsement, Project, User
from app.schemas import RecruiterCandidateOut

router = APIRouter(prefix="/api/recruiter", tags=["Recruiter Scout Mode"])


@router.get("/scout", response_model=List[RecruiterCandidateOut])
def scout_candidates(
    skill: Optional[str] = Query(None),
    min_endorsements: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != "recruiter":
        raise HTTPException(status_code=403, detail="Recruiter account required.")
    students = db.query(User).filter(User.role != "recruiter").all()
    projects = db.query(Project).all()
    endorsements = db.query(Endorsement).all()

    end_counts = {}
    for e in endorsements:
        end_counts[e.recipient_id] = end_counts.get(e.recipient_id, 0) + 1

    output = []
    for s in students:
        s_skills = s.skills or []
        if skill and not any(skill.lower() in sk.lower() for sk in s_skills):
            continue

        end_count = end_counts.get(s.id, 0)
        if end_count < min_endorsements:
            continue

        member_projs = [p for p in projects if s.id in (set(p.members or []) | {p.creator_id})]
        completed_count = sum(1 for p in member_projs if p.status == "Completed")
        total_count = len(member_projs)
        success_rate = round((completed_count / total_count * 100), 1) if total_count > 0 else 100.0

        output.append(RecruiterCandidateOut(
            user_id=s.id,
            full_name=s.full_name,
            email=mask_email(s.email),
            major=s.major,
            university=s.university,
            skills=s_skills,
            verified_endorsements=end_count,
            completed_projects=completed_count,
            success_rate=success_rate,
        ))

    output.sort(key=lambda x: (x.verified_endorsements, x.completed_projects), reverse=True)
    return output
