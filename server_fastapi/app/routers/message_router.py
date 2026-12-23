from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.database import get_db
from app.guardrails import check_message_safety
from app.models import Message, User
from app.schemas import MessageCreate, MessageOut

router = APIRouter(prefix="/api/messages", tags=["Workspace Messaging"])


@router.get("", response_model=List[MessageOut])
def list_messages(
    project_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Message)
    if project_id is not None:
        q = q.filter(Message.project_id == project_id)
    rows = q.order_by(Message.id.asc()).all()
    return [
        MessageOut(
            id=m.id,
            sender_id=m.sender_id,
            sender_name=m.sender_name,
            recipient_id=m.recipient_id,
            project_id=m.project_id,
            content=m.content,
            links=m.links or [],
            created_at=m.created_at.isoformat(),
        )
        for m in rows
    ]


@router.post("", response_model=MessageOut)
def send_message(
    msg_in: MessageCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    is_safe, reason = check_message_safety(msg_in.content)
    if not is_safe:
        raise HTTPException(status_code=400, detail=reason)

    msg = Message(
        sender_id=current_user.id,
        sender_name=current_user.full_name,
        recipient_id=msg_in.recipient_id,
        project_id=msg_in.project_id,
        content=msg_in.content.strip(),
        links=msg_in.links,
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)

    return MessageOut(
        id=msg.id,
        sender_id=msg.sender_id,
        sender_name=msg.sender_name,
        recipient_id=msg.recipient_id,
        project_id=msg.project_id,
        content=msg.content,
        links=msg.links or [],
        created_at=msg.created_at.isoformat(),
    )
