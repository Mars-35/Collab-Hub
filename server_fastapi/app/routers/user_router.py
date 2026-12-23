from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from app.guardrails import mask_email
from app.auth import get_current_user
from app.cloud_storage import cloud_storage
from app.database import get_db
from app.models import Endorsement, User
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
    q = db.query(User).filter(User.role == "student")
    if major:
        q = q.filter(User.major.ilike(f"%{major}%"))
    if availability:
        q = q.filter(User.availability == availability)

    users = q.all()
    if tech_stack:
        t_lower = tech_stack.lower()
        users = [u for u in users if any(t_lower in s.lower() for s in (u.skills or []))]

    return [_to_user_out(u, db) for u in users]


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
    if payload.availability is not None:
        current_user.availability = payload.availability
    if payload.bio is not None:
        current_user.bio = payload.bio

    db.commit()
    db.refresh(current_user)

    if current_user.role == "student":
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
