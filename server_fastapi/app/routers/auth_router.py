from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import (
    ALLOWED_ROLES,
    create_access_token,
    get_current_user,
    get_password_hash,
    validate_email_address,
    verify_password,
)
from app.database import get_db
from app.models import Endorsement, User
from app.schemas import TokenResponse, UserLogin, UserOut, UserRegister
from app.vector_engine import upsert_student_vector

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _user_dict(u: User) -> dict:
    return {
        "id": u.id,
        "email": u.email,
        "full_name": u.full_name,
        "role": u.role,
        "major": u.major,
        "university": u.university,
        "skills": u.skills or [],
        "interests": u.interests or [],
        "availability": u.availability,
        "bio": u.bio,
    }


@router.post("/register", response_model=TokenResponse)
def register(user_in: UserRegister, db: Session = Depends(get_db)):
    if not validate_email_address(user_in.email):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid email address.",
        )

    role_clean = user_in.role.strip().lower()
    if role_clean not in ALLOWED_ROLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid role selected.",
        )

    email_clean = user_in.email.strip().lower()
    if db.query(User).filter(User.email == email_clean).first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists.",
        )

    user = User(
        email=email_clean,
        password_hash=get_password_hash(user_in.password),
        full_name=user_in.full_name.strip(),
        role=role_clean,
        major=user_in.major.strip(),
        university=user_in.university.strip(),
        skills=user_in.skills,
        interests=user_in.interests,
        availability=user_in.availability,
        bio=user_in.bio,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    if user.role != "recruiter":
        upsert_student_vector(_user_dict(user))

    token = create_access_token(data={"sub": str(user.id), "email": user.email, "role": user.role})
    return {"access_token": token, "token_type": "bearer", "user": _user_dict(user)}


@router.post("/login", response_model=TokenResponse)
def login(credentials: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == credentials.email.strip().lower()).first()
    if not user or not verify_password(credentials.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")

    token = create_access_token(data={"sub": str(user.id), "email": user.email, "role": user.role})
    return {"access_token": token, "token_type": "bearer", "user": _user_dict(user)}


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    end_count = db.query(Endorsement).filter(Endorsement.recipient_id == current_user.id).count()
    return UserOut(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
        major=current_user.major,
        university=current_user.university,
        skills=current_user.skills or [],
        interests=current_user.interests or [],
        availability=current_user.availability,
        bio=current_user.bio,
        created_at=current_user.created_at.isoformat(),
        endorsement_count=end_count,
        avatar_url=current_user.avatar_url,
        resume_url=current_user.resume_url,
    )
