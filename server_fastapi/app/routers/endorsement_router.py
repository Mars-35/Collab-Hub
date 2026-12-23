from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import Endorsement, Project, User
from app.schemas import EndorsementCreate, EndorsementOut

router = APIRouter(prefix="/api/endorsements", tags=["Proof-of-Work Endorsements"])


@router.post("", response_model=EndorsementOut)
def create_endorsement(
    end_in: EndorsementCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    proj = db.query(Project).filter(Project.id == end_in.project_id).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Referenced project not found.")

    if proj.status != "Completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Proof-of-Work Requirement: Endorsements are locked until '{proj.title}' "
                f"is marked 'Completed'. Current status: '{proj.status}'."
            ),
        )

    if end_in.recipient_id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot endorse your own skills.")

    members = set(proj.members or [])
    members.add(proj.creator_id)
    if current_user.id not in members or end_in.recipient_id not in members:
        raise HTTPException(
            status_code=400,
            detail="Proof-of-Work Violation: Both you and the recipient must have collaborated on this completed project.",
        )

    end = Endorsement(
        endorser_id=current_user.id,
        endorser_name=current_user.full_name,
        recipient_id=end_in.recipient_id,
        project_id=end_in.project_id,
        skill_endorsed=end_in.skill_endorsed.strip(),
        comment=(end_in.comment or "").strip(),
    )
    db.add(end)
    db.commit()
    db.refresh(end)

    return EndorsementOut(
        id=end.id,
        endorser_id=end.endorser_id,
        endorser_name=end.endorser_name,
        recipient_id=end.recipient_id,
        project_id=end.project_id,
        skill_endorsed=end.skill_endorsed,
        comment=end.comment,
        created_at=end.created_at.isoformat(),
    )


@router.get("/user/{user_id}", response_model=List[EndorsementOut])
def get_user_endorsements(user_id: int, db: Session = Depends(get_db)):
    rows = db.query(Endorsement).filter(Endorsement.recipient_id == user_id).order_by(Endorsement.id.desc()).all()
    return [
        EndorsementOut(
            id=e.id,
            endorser_id=e.endorser_id,
            endorser_name=e.endorser_name,
            recipient_id=e.recipient_id,
            project_id=e.project_id,
            skill_endorsed=e.skill_endorsed,
            comment=e.comment,
            created_at=e.created_at.isoformat(),
        )
        for e in rows
    ]
