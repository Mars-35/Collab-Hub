"""Shared LLM helper and grounded RAG explanation generator for CollabHub."""
from __future__ import annotations

import json
import os
from typing import Any, Dict, List, Optional, Tuple

from pydantic import BaseModel, Field

from app.guardrails import check_grounding


class CandidateInsight(BaseModel):
    user_id: int
    suggested_role: str = Field(description="Best role for this candidate on the project")
    why_they_fit: str = Field(description="1-2 concise sentences grounded strictly in profile/endorsements")
    skill_gaps: List[str] = Field(default_factory=list, description="Requested skills missing from this candidate")


class MatchmakerInsights(BaseModel):
    insights: List[CandidateInsight]
    rag_notes: str = Field(description="One sentence summarizing overall pool fit")


def get_chat_llm():
    """Return a configured ChatOpenAI instance (Groq/OpenAI/Ollama compatible) or None."""
    api_key = (os.getenv("LLM_API_KEY") or os.getenv("OPENAI_API_KEY") or "").strip()
    model = (os.getenv("LLM_MODEL") or "openai/gpt-oss-20b").strip()
    base_url = (os.getenv("LLM_BASE_URL") or "https://api.groq.com/openai/v1").strip()

    if not api_key or api_key.lower().startswith("your"):
        return None

    from langchain_openai import ChatOpenAI

    return ChatOpenAI(
        api_key=api_key,
        model=model,
        base_url=base_url or None,
        temperature=0.2,
        timeout=30,
    )


def _infer_role(skills: List[str], major: str) -> str:
    s = {k.lower() for k in skills}
    if s & {"pytorch", "nlp", "langchain", "openai", "rag", "ml", "ai"}:
        return "AI / ML Engineer"
    if s & {"figma", "ui/ux", "design systems", "css"}:
        return "UI / UX Designer"
    if s & {"fastapi", "node.js", "postgresql", "pgvector", "docker", "c++", "microservices"}:
        return "Backend Engineer"
    if s & {"react", "next.js", "typescript", "tailwind css"}:
        return "Frontend Engineer"
    return f"{major} Collaborator" if major else "Core Collaborator"


def _deterministic_explanation(item: Dict[str, Any], query_skills: List[str]) -> Dict[str, Any]:
    cand = item["candidate"]
    overlap = item.get("skill_overlap") or []
    endorsed = cand.get("verified_endorsements") or []
    lower_cand = {s.lower() for s in cand.get("skills") or []}
    gaps = [sk for sk in query_skills if sk.lower() not in lower_cand]
    role = _infer_role(cand.get("skills") or [], cand.get("major", ""))

    parts = [f"Semantic match {int(item['similarity_score'] * 100)}% based on profile embeddings"]
    if overlap:
        parts.append(f"matching skills: {', '.join(overlap)}")
    if endorsed:
        parts.append(f"verified endorsements in: {', '.join(endorsed)}")
    if cand.get("completed_projects"):
        parts.append(f"{cand['completed_projects']} completed project(s)")

    return {
        "suggested_role": role,
        "explanation": "; ".join(parts) + ".",
        "skill_gaps": gaps,
        "grounded": True,
    }


def generate_rag_explanations(
    project_description: str,
    required_skills: List[str],
    ranked_items: List[Dict[str, Any]],
    use_llm: bool = True,
) -> Tuple[Dict[int, Dict[str, Any]], bool, Optional[str]]:
    """Enrich ranked candidates with RAG explanations (LLM or grounded fallback).

    Returns (insights_by_user_id, llm_used, rag_notes).
    """
    fallback_map = {
        item["candidate"]["user_id"]: _deterministic_explanation(item, required_skills)
        for item in ranked_items
    }
    if not use_llm or not ranked_items:
        return fallback_map, False, "Deterministic vector + skill-overlap explanations (LLM disabled or unavailable)."

    llm = get_chat_llm()
    if llm is None:
        return fallback_map, False, "Set LLM_API_KEY in server_fastapi/.env to enable Groq/OpenAI RAG summaries."

    context_blocks = []
    allowed_terms_by_uid: Dict[int, List[str]] = {}
    for idx, item in enumerate(ranked_items, 1):
        c = item["candidate"]
        uid = c["user_id"]
        endorsed = c.get("verified_endorsements") or []
        skills = c.get("skills") or []
        allowed_terms_by_uid[uid] = [*skills, *endorsed, c.get("major", ""), c.get("bio", ""), c.get("university", "")]
        context_blocks.append({
            "ref": f"[{idx}]",
            "user_id": uid,
            "name": c["full_name"],
            "major": c["major"],
            "university": c["university"],
            "availability": c["availability"],
            "skills": skills,
            "verified_endorsements": endorsed,
            "completed_projects": c.get("completed_projects", 0),
            "bio": c.get("bio", ""),
            "vector_match_score": item["similarity_score"],
            "skill_overlap": item.get("skill_overlap", []),
        })

    system_prompt = (
        "You are CollabHub's grounded RAG teammate matchmaker. "
        "Explain why each candidate fits using ONLY the retrieved JSON profile facts. "
        "Do NOT invent employers, degrees, certifications, or skills not in the data. "
        "Mention verified endorsements and completed projects only if present. "
        "Keep each why_they_fit to 1-2 short, clear sentences."
    )
    human_prompt = (
        f"Project description: {project_description}\n"
        f"Required skills: {required_skills}\n\n"
        f"Retrieved candidates:\n{json.dumps(context_blocks, indent=2)}"
    )

    try:
        structured = llm.with_structured_output(MatchmakerInsights)
        result: MatchmakerInsights = structured.invoke([
            ("system", system_prompt),
            ("human", human_prompt),
        ])
        out: Dict[int, Dict[str, Any]] = dict(fallback_map)
        for ins in result.insights:
            if ins.user_id not in out:
                continue
            is_grounded = check_grounding(ins.why_they_fit, allowed_terms_by_uid.get(ins.user_id, []))
            out[ins.user_id] = {
                "suggested_role": ins.suggested_role or out[ins.user_id]["suggested_role"],
                "explanation": ins.why_they_fit if is_grounded else out[ins.user_id]["explanation"],
                "skill_gaps": ins.skill_gaps,
                "grounded": is_grounded,
            }
        return out, True, result.rag_notes
    except Exception as e:
        print(f"RAG Matchmaker LLM fallback notice: {e}")
        return fallback_map, False, "Returned grounded fallback explanations (LLM call failed)."
