from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class UserRegister(BaseModel):
    email: str
    password: str = Field(..., min_length=6)
    full_name: str
    role: str = "student"  # student | recruiter
    major: str = "Computer Science"
    university: str = "University"
    skills: List[str] = []
    interests: List[str] = []
    availability: str = "Available"
    bio: str = ""


class UserLogin(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


class UserUpdate(BaseModel):
    major: Optional[str] = None
    university: Optional[str] = None
    skills: Optional[List[str]] = None
    interests: Optional[List[str]] = None
    availability: Optional[str] = None
    bio: Optional[str] = None


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    major: str
    university: str
    skills: List[str]
    interests: List[str] = []
    availability: str
    bio: str
    created_at: str
    endorsement_count: int = 0
    avatar_url: Optional[str] = None
    resume_url: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class ProjectCreate(BaseModel):
    title: str
    description: str
    required_skills: List[str] = []
    domain: str = "AI/ML"
    team_size: int = Field(3, ge=2, le=10)


class ProjectOut(BaseModel):
    pending: list[dict] = []
    requested: bool = False
    id: int
    title: str
    description: str
    required_skills: List[str]
    domain: str
    team_size: int
    current_team: int
    status: str
    creator_id: int
    creator_name: str
    members: List[int] = []
    created_at: str

    model_config = ConfigDict(from_attributes=True)


class EndorsementCreate(BaseModel):
    recipient_id: int
    project_id: int
    skill_endorsed: str
    comment: Optional[str] = ""


class EndorsementOut(BaseModel):
    id: int
    endorser_id: int
    endorser_name: str
    recipient_id: int
    project_id: int
    skill_endorsed: str
    comment: str
    created_at: str

    model_config = ConfigDict(from_attributes=True)


class MessageCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)
    recipient_id: Optional[int] = None
    project_id: Optional[int] = None
    links: List[str] = []


class MessageOut(BaseModel):
    id: int
    sender_id: int
    sender_name: str
    recipient_id: Optional[int]
    project_id: Optional[int]
    content: str
    links: List[str]
    created_at: str

    model_config = ConfigDict(from_attributes=True)


class MatchRequest(BaseModel):
    project_description: str = Field(..., min_length=5)
    required_skills: List[str] = []
    top_k: int = Field(5, ge=1, le=15)
    use_llm: bool = True


class CandidateMatch(BaseModel):
    user_id: int
    full_name: str
    email: str
    major: str
    university: str
    skills: List[str]
    interests: List[str] = []
    availability: str
    similarity_score: float
    skill_overlap: List[str]
    verified_endorsements: List[str] = []
    completed_projects: int = 0
    suggested_role: str = "Collaborator"
    explanation: str
    skill_gaps: List[str] = []
    grounded: bool = True


class SemanticMatchResponse(BaseModel):
    query_text: str
    matches: List[CandidateMatch]
    query_latency_ms: float
    vector_dim: int
    search_method: str
    llm_used: bool = False
    rag_notes: Optional[str] = None


class TeamBuildRequest(BaseModel):
    project_description: str = Field(..., min_length=10)
    team_size: int = Field(3, ge=2, le=6)
    preferred_skills: List[str] = []


class TeamRoleMember(BaseModel):
    role: str
    user_id: int
    full_name: str
    major: str
    university: str
    availability: str
    skills: List[str]
    match_score: float
    verified_endorsements: List[str] = []
    reason: str
    skill_gaps: List[str] = []


class TeamBuildResponse(BaseModel):
    project_summary: str
    extracted_roles: List[str]
    extracted_skills: List[str]
    team: List[TeamRoleMember]
    overall_skill_gaps: List[str]
    draft_invite_message: str
    agent_trace: List[str]
    retried: bool = False
    llm_used: bool = False
    grounded: bool = True
    latency_ms: float


class RecruiterCandidateOut(BaseModel):
    user_id: int
    full_name: str
    email: str
    major: str
    university: str
    skills: List[str]
    verified_endorsements: int
    completed_projects: int
    success_rate: float
