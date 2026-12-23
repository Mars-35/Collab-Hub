from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from app.guardrails import mask_email
from app.auth import get_current_user
from app.cloud_storage import cloud_storage
from app.database import get_db
from app.models import Endorsement, Project, User
from app.schemas import UserOut, UserUpdate
from app.vector_engine import upsert_student_vector

router = APIRouter(prefix="/api/users", tags=["Users"])


def _to_user_out(u: User, db: Session) -> UserOut:
    end_count = db.query(Endorsement).filter(Endorsement.recipient_id == u.id).count()
    return UserOut(
        id=u.id,
        email=mask_email(u.email),
        full_name=u.full_name,
        role=u.role,
        major=u.major,
        university=u.university,
        skills=u.skills or [],
        interests=u.interests or [],
        availability=u.availability,
        bio=u.bio,
        created_at=u.created_at.isoformat(),
        endorsement_count=end_count,
        avatar_url=u.avatar_url,
        resume_url=u.resume_url,
    )


@router.get("", response_model=List[UserOut])
def list_users(
    tech_stack: Optional[str] = Query(None),
    major: Optional[str] = Query(None),
    availability: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    q = db.query(User).filter(User.role != "recruiter")
    if major:
        q = q.filter(User.major.ilike(f"%{major}%"))
    if availability:
        q = q.filter(User.availability == availability)

    users = q.all()
    if tech_stack:
        t_lower = tech_stack.lower()
        users = [u for u in users if any(t_lower in s.lower() for s in (u.skills or []))]

    return [_to_user_out(u, db) for u in users]


@router.get("/leaderboard")
def get_leaderboard(limit: int = Query(20, ge=1, le=100), db: Session = Depends(get_db)):
    """Rank builders by Proof-of-Work score: endorsements (10 pts), completed (15 pts), active (3 pts)."""
    users = db.query(User).filter(User.role != "recruiter").all()
    projects = db.query(Project).all()
    endorsements = db.query(Endorsement).all()

    end_counts: dict[int, int] = {}
    for e in endorsements:
        end_counts[e.recipient_id] = end_counts.get(e.recipient_id, 0) + 1

    board = []
    for u in users:
        member_projs = [p for p in projects if u.id in (set(p.members or []) | {p.creator_id})]
        completed = sum(1 for p in member_projs if p.status == "Completed")
        active = sum(1 for p in member_projs if p.status != "Completed")
        end_count = end_counts.get(u.id, 0)
        score = (end_count * 10) + (completed * 15) + (active * 3)
        board.append({
            "user_id": u.id,
            "full_name": u.full_name,
            "role": u.role,
            "major": u.major,
            "university": u.university,
            "skills": (u.skills or [])[:4],
            "verified_endorsements": end_count,
            "completed_projects": completed,
            "active_projects": active,
            "score": score,
        })

    board.sort(key=lambda x: (x["score"], x["verified_endorsements"], x["completed_projects"]), reverse=True)
    for idx, row in enumerate(board[:limit], 1):
        row["rank"] = idx
    return board[:limit]


@router.get("/{user_id}", response_model=UserOut)
def get_user_by_id(user_id: int, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return _to_user_out(user, db)


@router.post("/upload-avatar")
async def upload_avatar(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    contents = await file.read()
    cdn_url = cloud_storage.upload_file(contents, f"avatar_{current_user.id}_{file.filename}", file.content_type)
    current_user.avatar_url = cdn_url
    db.commit()
    return {"message": "Avatar uploaded successfully", "avatar_url": cdn_url}


@router.put("/profile", response_model=UserOut)
def update_profile(
    payload: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.major is not None:
        current_user.major = payload.major
    if payload.university is not None:
        current_user.university = payload.university
    if payload.skills is not None:
        current_user.skills = payload.skills
    if payload.interests is not None:
        current_user.interests = payload.interests
    if payload.availability is not None:
        current_user.availability = payload.availability
    if payload.bio is not None:
        current_user.bio = payload.bio

    db.commit()
    db.refresh(current_user)

    if current_user.role != "recruiter":
        upsert_student_vector({
            "id": current_user.id,
            "full_name": current_user.full_name,
            "major": current_user.major,
            "university": current_user.university,
            "skills": current_user.skills or [],
            "availability": current_user.availability,
            "bio": current_user.bio,
        })

    return _to_user_out(current_user, db)
