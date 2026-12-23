from datetime import datetime
from sqlalchemy import Column, DateTime, ForeignKey, Integer, JSON, String, Text
from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)
    role = Column(String(32), default="student", nullable=False)  # student | recruiter
    major = Column(String(128), default="Computer Science", nullable=False)
    university = Column(String(128), default="University", nullable=False)
    skills = Column(JSON, default=list, nullable=False)
    interests = Column(JSON, default=list, nullable=False)
    availability = Column(String(64), default="Available", nullable=False)
    bio = Column(Text, default="", nullable=False)
    avatar_url = Column(String(512), nullable=True)
    resume_url = Column(String(512), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Project(Base):
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    required_skills = Column(JSON, default=list, nullable=False)
    domain = Column(String(64), default="AI/ML", nullable=False)
    team_size = Column(Integer, default=3, nullable=False)
    current_team = Column(Integer, default=1, nullable=False)
    status = Column(String(32), default="Recruiting", nullable=False)  # Recruiting | In Progress | Completed
    creator_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    creator_name = Column(String(255), nullable=False)
    members = Column(JSON, default=list, nullable=False)  # list[int] user IDs
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Endorsement(Base):
    __tablename__ = "endorsements"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    endorser_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    endorser_name = Column(String(255), nullable=False)
    recipient_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=False)
    skill_endorsed = Column(String(128), nullable=False)
    comment = Column(Text, default="", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    sender_name = Column(String(255), nullable=False)
    recipient_id = Column(Integer, nullable=True)
    project_id = Column(Integer, nullable=True)
    content = Column(Text, nullable=False)
    links = Column(JSON, default=list, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class JoinRequest(Base):
    __tablename__ = "join_requests"

    id = Column(Integer, primary_key=True)
    project_id = Column(Integer, ForeignKey("projects.id"), index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    recipient_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    sender_name = Column(String(255), default="CollabHub", nullable=False)
    project_id = Column(Integer, ForeignKey("projects.id"), nullable=True)
    project_title = Column(String(255), nullable=True)
    notif_type = Column(String(32), default="invite", nullable=False)  # invite | project_match | join_request | update
    role_suggested = Column(String(128), nullable=True)
    message = Column(Text, default="", nullable=False)
    status = Column(String(32), default="pending", nullable=False)  # pending | accepted | declined | info
    is_read = Column(Integer, default=0, nullable=False)  # 0 unread | 1 read
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
