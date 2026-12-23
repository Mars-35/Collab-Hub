from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.auth import get_current_user, get_optional_user
from app.database import get_db
from app.models import JoinRequest, Notification, Project, User
from app.schemas import ProjectCreate, ProjectOut

router = APIRouter(prefix="/api/projects", tags=["Projects"])


def _to_project_out(p: Project) -> ProjectOut:
    return ProjectOut(
        id=p.id,
        title=p.title,
        description=p.description,
        required_skills=p.required_skills or [],
        domain=p.domain,
        team_size=p.team_size,
        current_team=p.current_team,
        status=p.status,
        creator_id=p.creator_id,
        creator_name=p.creator_name,
        members=p.members or [],
        created_at=p.created_at.isoformat(),
    )


@router.get("", response_model=List[ProjectOut])
def list_projects(
    domain: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(get_optional_user),
):
    q = db.query(Project)
    if domain:
        q = q.filter(Project.domain == domain)
    if status:
        q = q.filter(Project.status == status)
    out = []
    for p in q.order_by(Project.id.desc()).all():
        item = _to_project_out(p)
        if user:
            reqs = db.query(JoinRequest).filter(JoinRequest.project_id == p.id)
            item.requested = reqs.filter(JoinRequest.user_id == user.id).count() > 0
            if user.id == p.creator_id:
                item.pending = [{"user_id": r.user_id, "full_name": db.get(User, r.user_id).full_name} for r in reqs]
        out.append(item)
    return out


@router.post("", response_model=ProjectOut)
def create_project(
    proj_in: ProjectCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    proj = Project(
        title=proj_in.title.strip(),
        description=proj_in.description.strip(),
        required_skills=proj_in.required_skills,
        domain=proj_in.domain,
        team_size=proj_in.team_size,
        current_team=1,
        status="Recruiting",
        creator_id=current_user.id,
        creator_name=current_user.full_name,
        members=[current_user.id],
    )
    db.add(proj)
    db.commit()
    db.refresh(proj)

    # Notify matching users whose skills or areas of interest align with the new project.
    proj_skills = {s.lower().strip() for s in (proj.required_skills or []) if s.strip()}
    proj_domain = (proj.domain or "").lower().strip()
    candidates = db.query(User).filter(User.id != current_user.id, User.role != "recruiter").all()
    scored = []
    for u in candidates:
        u_skills = {s.lower().strip() for s in (u.skills or [])}
        u_interests = {i.lower().strip() for i in (u.interests or [])}
        u_major = (u.major or "").lower()
        skill_hits = sorted(proj_skills & u_skills)
        domain_hit = bool(
            proj_domain and (
                proj_domain in u_interests
                or proj_domain in u_major
                or any(proj_domain in i or i in proj_domain for i in u_interests)
            )
        )
        if skill_hits or domain_hit:
            scored.append((len(skill_hits) * 2 + (1 if domain_hit else 0), u, skill_hits, domain_hit))

    scored.sort(key=lambda x: x[0], reverse=True)
    for _, u, skill_hits, domain_hit in scored[:12]:
        reasons = []
        if skill_hits:
            reasons.append(f"skills: {', '.join(skill_hits[:3])}")
        if domain_hit:
            reasons.append(f"interest: {proj.domain}")
        db.add(Notification(
            recipient_id=u.id,
            sender_id=current_user.id,
            sender_name=current_user.full_name,
            project_id=proj.id,
            project_title=proj.title,
            notif_type="project_match",
            message=f"New project '{proj.title}' matches your {' & '.join(reasons)}.",
            status="info",
            is_read=0,
        ))
    if scored:
        db.commit()

    return _to_project_out(proj)


@router.post("/{project_id}/join", response_model=ProjectOut)
def join_project(
    project_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    proj = db.query(Project).filter(Project.id == project_id).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")

    members = list(proj.members or [])
    if current_user.id in members:
        raise HTTPException(status_code=400, detail="You are already a member of this project.")
    if proj.current_team >= proj.team_size:
        raise HTTPException(status_code=400, detail="Project team size limit reached.")

    mine = {"project_id": project_id, "user_id": current_user.id}
    if not db.query(JoinRequest).filter_by(**mine).first():
        db.add(JoinRequest(**mine))
        db.add(Notification(
            recipient_id=proj.creator_id,
            sender_id=current_user.id,
            sender_name=current_user.full_name,
            project_id=proj.id,
            project_title=proj.title,
            notif_type="join_request",
            message=f"{current_user.full_name} requested to join '{proj.title}'.",
            status="info",
            is_read=0,
        ))
        db.commit()
    item = _to_project_out(proj)
    item.requested = True
    return item


@router.post("/{project_id}/requests/{user_id}", response_model=ProjectOut)
def decide_request(
    project_id: int,
    user_id: int,
    approve: bool = Query(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    proj = db.get(Project, project_id)
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if proj.creator_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the project creator can decide requests.")
    req = db.query(JoinRequest).filter_by(project_id=project_id, user_id=user_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    if approve:
        if proj.current_team >= proj.team_size:
            raise HTTPException(status_code=400, detail="Project team size limit reached.")
        proj.members = [*(proj.members or []), user_id]
        proj.current_team = len(proj.members)
    db.delete(req)
    db.add(Notification(
        recipient_id=user_id,
        sender_id=current_user.id,
        sender_name=current_user.full_name,
        project_id=proj.id,
        project_title=proj.title,
        notif_type="update",
        message=(
            f"Your request to join '{proj.title}' was approved! Welcome to the team."
            if approve
            else f"Your request to join '{proj.title}' was declined."
        ),
        status="info",
        is_read=0,
    ))
    db.commit()
    db.refresh(proj)
    return _to_project_out(proj)


@router.put("/{project_id}/status", response_model=ProjectOut)
def update_project_status(
    project_id: int,
    status: str = Query(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    proj = db.query(Project).filter(Project.id == project_id).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    if proj.creator_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the project creator can change status.")
    if status not in ["Recruiting", "In Progress", "Completed"]:
        raise HTTPException(status_code=400, detail="Status must be Recruiting, In Progress, or Completed.")

    proj.status = status
    db.commit()
    db.refresh(proj)
    return _to_project_out(proj)
