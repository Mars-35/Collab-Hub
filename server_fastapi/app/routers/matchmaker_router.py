from typing import Any, Dict

from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app import team_review
from app.auth import get_current_user
from app.database import get_db
from app.guardrails import mask_email
from app.models import Endorsement, Project, User
from app.rag_matchmaker import generate_rag_explanations
from app.schemas import (
    CandidateMatch,
    MatchRequest,
    SemanticMatchResponse,
    TeamBuildRequest,
    TeamBuildResponse,
    TeamRoleMember,
)
from app.team_agent import run_team_builder_agent
from app.vector_engine import VECTOR_DIM, search_similar_students

router = APIRouter(prefix="/api/matchmaker", tags=["AI RAG Matchmaker & LangGraph Agent"])


def _load_candidates_by_id(db: Session) -> Dict[int, Dict[str, Any]]:
    students = db.query(User).filter(User.role != "recruiter").all()
    endorsements = db.query(Endorsement).all()
    completed_projects = db.query(Project).filter(Project.status == "Completed").all()

    endorsed_map: Dict[int, list[str]] = {}
    for e in endorsements:
        endorsed_map.setdefault(e.recipient_id, [])
        if e.skill_endorsed not in endorsed_map[e.recipient_id]:
            endorsed_map[e.recipient_id].append(e.skill_endorsed)

    completed_count_map: Dict[int, int] = {}
    for p in completed_projects:
        for uid in set(p.members or []) | {p.creator_id}:
            completed_count_map[uid] = completed_count_map.get(uid, 0) + 1

    return {
        s.id: {
            "id": s.id,
            "user_id": s.id,
            "full_name": s.full_name,
            "email": mask_email(s.email),
            "major": s.major,
            "university": s.university,
            "skills": s.skills or [],
            "availability": s.availability,
            "bio": s.bio,
            "verified_endorsements": endorsed_map.get(s.id, []),
            "completed_projects": completed_count_map.get(s.id, 0),
        }
        for s in students
    }


@router.post("/recommend", response_model=SemanticMatchResponse)
def recommend_teammates(req: MatchRequest, db: Session = Depends(get_db)):
    candidates_by_id = _load_candidates_by_id(db)
    ranked, latency_ms = search_similar_students(
        query_text=req.project_description,
        query_skills=req.required_skills,
        candidates_by_id=candidates_by_id,
        top_k=req.top_k,
    )

    insights, llm_used, rag_notes = generate_rag_explanations(
        project_description=req.project_description,
        required_skills=req.required_skills,
        ranked_items=ranked,
        use_llm=req.use_llm,
    )

    matches = []
    for item in ranked:
        c = item["candidate"]
        ins = insights.get(c["user_id"], {})
        matches.append(CandidateMatch(
            user_id=c["user_id"],
            full_name=c["full_name"],
            email=c["email"],
            major=c["major"],
            university=c["university"],
            skills=c["skills"],
            availability=c["availability"],
            similarity_score=item["similarity_score"],
            skill_overlap=item["skill_overlap"],
            verified_endorsements=c["verified_endorsements"],
            completed_projects=c["completed_projects"],
            suggested_role=ins.get("suggested_role", "Collaborator"),
            explanation=ins.get("explanation", ""),
            skill_gaps=ins.get("skill_gaps", []),
            grounded=ins.get("grounded", True),
        ))

    return SemanticMatchResponse(
        query_text=req.project_description,
        matches=matches,
        query_latency_ms=latency_ms,
        vector_dim=VECTOR_DIM,
        search_method="ChromaDB Cosine Search (all-MiniLM-L6-v2) + LangChain RAG",
        llm_used=llm_used,
        rag_notes=rag_notes,
    )


@router.post("/build-team", response_model=TeamBuildResponse)
def build_team(req: TeamBuildRequest, db: Session = Depends(get_db)):
    candidates_by_id = _load_candidates_by_id(db)
    result = run_team_builder_agent(
        project_description=req.project_description,
        team_size=req.team_size,
        preferred_skills=req.preferred_skills,
        candidates_by_id=candidates_by_id,
    )
    return TeamBuildResponse(
        project_summary=result["project_summary"],
        extracted_roles=result["extracted_roles"],
        extracted_skills=result["extracted_skills"],
        team=[TeamRoleMember(**m) for m in result["team"]],
        overall_skill_gaps=result["overall_skill_gaps"],
        draft_invite_message=result["draft_invite_message"],
        agent_trace=result["agent_trace"],
        retried=result["retried"],
        llm_used=result["llm_used"],
        grounded=result["grounded"],
        latency_ms=result["latency_ms"],
    )


def _team_view(thread_id, ids, people):
    return {"thread_id": thread_id,
            "team": [{"user_id": i, "full_name": people[i]["full_name"], "skills": people[i]["skills"]} for i in ids]}


@router.post("/review")
def start_review(req: TeamBuildRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    people = _load_candidates_by_id(db)
    people.pop(user.id, None)
    ranked, _ = search_similar_students(req.project_description, req.preferred_skills, people, top_k=20)
    pool = [r["candidate"]["user_id"] for r in ranked]
    built = run_team_builder_agent(project_description=req.project_description, team_size=req.team_size,
                                   preferred_skills=req.preferred_skills, candidates_by_id=people)
    team = [m["user_id"] for m in built["team"]]
    thread_id = uuid4().hex
    team_review.start(thread_id, user.id, team, pool)
    return _team_view(thread_id, team, people)


@router.post("/review/{thread_id}")
def decide_review(thread_id: str, reject_user_id: int | None = None,
                  user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = team_review.graph.get_state(team_review.config(thread_id)).values
    if not state or state["owner"] != user.id:
        raise HTTPException(status_code=404, detail="Review not found")
    if state["done"]:
        raise HTTPException(status_code=400, detail="Team already approved.")
    state = team_review.decide(thread_id, reject_user_id)
    return {**_team_view(thread_id, state["team"], _load_candidates_by_id(db)), "approved": state["done"]}
