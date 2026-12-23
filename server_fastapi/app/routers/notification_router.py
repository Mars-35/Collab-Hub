from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.models import Notification, Project, User

router = APIRouter(prefix="/api/notifications", tags=["Notifications & Invites"])


class InviteRequest(BaseModel):
    recipient_id: int
    project_id: Optional[int] = None
    role: Optional[str] = Field(None, max_length=120)
    message: str = Field("", max_length=600)


class TeamInviteItem(BaseModel):
    recipient_id: int
    role: Optional[str] = None


class BulkInviteRequest(BaseModel):
    invites: List[TeamInviteItem] = Field(..., min_length=1, max_length=10)
    project_id: Optional[int] = None
    message: str = Field("", max_length=600)


def _serialize(n: Notification) -> dict:
    return {
        "id": n.id,
        "recipient_id": n.recipient_id,
        "sender_id": n.sender_id,
        "sender_name": n.sender_name,
        "project_id": n.project_id,
        "project_title": n.project_title,
        "notif_type": n.notif_type,
        "role_suggested": n.role_suggested,
        "message": n.message,
        "status": n.status,
        "is_read": bool(n.is_read),
        "created_at": n.created_at.isoformat(),
    }


def _create_invite(db: Session, sender: User, recipient_id: int, project_id: Optional[int],
                   role: Optional[str], message: str) -> tuple[Notification | None, str]:
    if recipient_id == sender.id:
        return None, "You cannot invite yourself."
    recipient = db.get(User, recipient_id)
    if not recipient:
        return None, "User not found."

    project_title = None
    if project_id is not None:
        proj = db.get(Project, project_id)
        if not proj:
            return None, "Project not found."
        project_title = proj.title
        if recipient_id in (proj.members or []):
            return None, f"{recipient.full_name} is already on '{proj.title}'."

    dup = (
        db.query(Notification)
        .filter(
            Notification.recipient_id == recipient_id,
            Notification.sender_id == sender.id,
            Notification.project_id == project_id,
            Notification.notif_type == "invite",
            Notification.status == "pending",
        )
        .first()
    )
    if dup:
        return dup, "already_invited"

    default_msg = (
        f"{sender.full_name} invited you to collaborate"
        + (f" as {role}" if role else "")
        + (f" on '{project_title}'" if project_title else "")
        + "."
    )
    notif = Notification(
        recipient_id=recipient_id,
        sender_id=sender.id,
        sender_name=sender.full_name,
        project_id=project_id,
        project_title=project_title,
        notif_type="invite",
        role_suggested=(role or "").strip() or None,
        message=(message or "").strip() or default_msg,
        status="pending",
        is_read=0,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)
    return notif, "sent"


@router.get("")
def list_notifications(
    unread_only: bool = Query(False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Notification).filter(Notification.recipient_id == current_user.id)
    unread_count = q.filter(Notification.is_read == 0).count()
    if unread_only:
        q = q.filter(Notification.is_read == 0)
    rows = q.order_by(Notification.id.desc()).limit(50).all()
    return {
        "unread_count": unread_count,
        "notifications": [_serialize(n) for n in rows],
    }


@router.post("/invite")
def send_invite(
    body: InviteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif, outcome = _create_invite(
        db, current_user, body.recipient_id, body.project_id, body.role, body.message
    )
    if notif is None:
        raise HTTPException(status_code=400, detail=outcome)
    return {
        "status": outcome,
        "message": "Invite already pending." if outcome == "already_invited" else "Invite sent!",
        "notification": _serialize(notif),
    }


@router.post("/invite-team")
def send_bulk_invite(
    body: BulkInviteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sent, skipped = 0, 0
    for item in body.invites:
        notif, outcome = _create_invite(
            db, current_user, item.recipient_id, body.project_id, item.role, body.message
        )
        if notif and outcome == "sent":
            sent += 1
        else:
            skipped += 1
    return {"sent": sent, "skipped": skipped, "message": f"Sent {sent} invite(s)."}


@router.post("/{notif_id}/respond")
def respond_to_invite(
    notif_id: int,
    action: str = Query(..., pattern="^(accept|decline)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = db.get(Notification, notif_id)
    if not notif or notif.recipient_id != current_user.id:
        raise HTTPException(status_code=404, detail="Notification not found.")
    if notif.notif_type != "invite" or notif.status != "pending":
        raise HTTPException(status_code=400, detail="This invite is no longer pending.")

    notif.is_read = 1
    joined_project = False

    if action == "accept":
        notif.status = "accepted"
        if notif.project_id:
            proj = db.get(Project, notif.project_id)
            if proj and current_user.id not in (proj.members or []):
                if proj.current_team < proj.team_size:
                    proj.members = [*(proj.members or []), current_user.id]
                    proj.current_team = len(proj.members)
                    joined_project = True
    else:
        notif.status = "declined"

    if notif.sender_id:
        reply_text = (
            f"{current_user.full_name} accepted your invite"
            + (f" and joined '{notif.project_title}'!" if joined_project else "!")
            if action == "accept"
            else f"{current_user.full_name} declined your invite"
            + (f" for '{notif.project_title}'." if notif.project_title else ".")
        )
        db.add(Notification(
            recipient_id=notif.sender_id,
            sender_id=current_user.id,
            sender_name=current_user.full_name,
            project_id=notif.project_id,
            project_title=notif.project_title,
            notif_type="update",
            message=reply_text,
            status="info",
            is_read=0,
        ))

    db.commit()
    db.refresh(notif)
    return {"notification": _serialize(notif), "joined_project": joined_project}


@router.post("/read-all")
def mark_all_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(
        Notification.recipient_id == current_user.id,
        Notification.is_read == 0,
    ).update({"is_read": 1})
    db.commit()
    return {"message": "All notifications marked as read."}
