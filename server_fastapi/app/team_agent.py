"""LangGraph 4-node AI Team-Builder Agent for CollabHub.

Nodes:
  1. parse_project     -> extract roles and required skills
  2. search_candidates -> semantic vector search via ChromaDB
  3. verify_and_rank   -> prioritize availability & proof-of-work endorsements
  (conditional edge)   -> broaden search & retry ONCE if team is incomplete
  4. draft_team_plan   -> assemble balanced team + grounded reasons + invite draft
"""
from __future__ import annotations

import json
import time
from typing import Any, Dict, List, TypedDict

from langgraph.graph import END, StateGraph
from pydantic import BaseModel, Field

from app.guardrails import check_grounding
from app.rag_matchmaker import _infer_role, get_chat_llm
from app.vector_engine import search_similar_students


class ParsedProjectPlan(BaseModel):
    roles: List[str] = Field(description="Distinct team roles needed, length matching team_size")
    skills: List[str] = Field(description="Key technical/design skills needed")
    project_summary: str = Field(description="One crisp sentence summarizing the project goal")


class DraftedInvite(BaseModel):
    draft_invite_message: str = Field(description="Friendly short message inviting the team to collaborate")
    overall_skill_gaps: List[str] = Field(default_factory=list, description="Requested skills still missing across team")


class TeamAgentState(TypedDict):
    project_description: str
    team_size: int
    preferred_skills: List[str]
    candidates_by_id: Dict[int, Dict[str, Any]]

    project_summary: str
    extracted_roles: List[str]
    extracted_skills: List[str]
    pool: List[Dict[str, Any]]
    selected_team: List[Dict[str, Any]]
    overall_skill_gaps: List[str]
    draft_invite_message: str

    attempts: int
    retried: bool
    llm_used: bool
    grounded: bool
    agent_trace: List[str]


KNOWN_SKILL_KEYWORDS = [
    "Python", "FastAPI", "React", "TypeScript", "Node.js", "Next.js", "Tailwind CSS",
    "PostgreSQL", "pgvector", "MongoDB", "Docker", "PyTorch", "NLP", "LangChain",
    "LangGraph", "OpenAI", "RAG", "Figma", "UI/UX", "GraphQL", "C++", "Microservices",
]


def _parse_project(state: TeamAgentState) -> TeamAgentState:
    desc = state["project_description"]
    size = state["team_size"]
    pref = [s.strip() for s in state["preferred_skills"] if s.strip()]
    trace = list(state["agent_trace"])
    llm_used = state["llm_used"]

    llm = get_chat_llm()
    if llm is not None:
        try:
            structured = llm.with_structured_output(ParsedProjectPlan)
            parsed: ParsedProjectPlan = structured.invoke([
                ("system", "Extract exactly `team_size` distinct student project roles, key skills, and a 1-sentence summary."),
                ("human", f"Project: {desc}\nPreferred skills: {pref}\nTeam size: {size}"),
            ])
            roles = [r.strip() for r in parsed.roles if r.strip()][:size]
            skills = list(dict.fromkeys([*pref, *[s.strip() for s in parsed.skills if s.strip()]]))
            if len(roles) >= 1:
                trace.append(f"parse_project (LLM): extracted {len(roles)} roles & {len(skills)} skills")
                return {
                    **state,
                    "project_summary": parsed.project_summary,
                    "extracted_roles": roles,
                    "extracted_skills": skills,
                    "llm_used": True,
                    "agent_trace": trace,
                }
        except Exception as e:
            trace.append(f"parse_project: LLM fallback ({type(e).__name__})")

    # Deterministic heuristic fallback
    desc_lower = desc.lower()
    detected = [kw for kw in KNOWN_SKILL_KEYWORDS if kw.lower() in desc_lower]
    skills = list(dict.fromkeys([*pref, *detected])) or ["Python", "React", "FastAPI"]
    default_roles = ["AI / ML Engineer", "Backend Engineer", "Frontend Engineer", "UI / UX Designer", "Data Engineer", "QA & DevOps"]
    roles = default_roles[:size]
    trace.append(f"parse_project (heuristic): extracted {len(roles)} roles & {len(skills)} skills")
    return {
        **state,
        "project_summary": desc.strip()[:160],
        "extracted_roles": roles,
        "extracted_skills": skills,
        "llm_used": llm_used,
        "agent_trace": trace,
    }


def _search_candidates(state: TeamAgentState) -> TeamAgentState:
    attempts = state["attempts"] + 1
    trace = list(state["agent_trace"])
    retried = attempts > 1

    # On retry, broaden the search by dropping strict skill filters
    query_skills = state["extracted_skills"] if not retried else state["extracted_skills"][:2]
    fetch_k = min(max(state["team_size"] * 4, 12), max(len(state["candidates_by_id"]), 1))

    ranked, latency = search_similar_students(
        query_text=state["project_description"],
        query_skills=query_skills,
        candidates_by_id=state["candidates_by_id"],
        top_k=fetch_k,
    )
    mode = "broadened retry" if retried else "initial"
    trace.append(f"search_candidates ({mode}): retrieved {len(ranked)} candidates in {latency}ms")
    return {
        **state,
        "pool": ranked,
        "attempts": attempts,
        "retried": retried,
        "agent_trace": trace,
    }


def _verify_and_rank(state: TeamAgentState) -> TeamAgentState:
    trace = list(state["agent_trace"])
    size = state["team_size"]
    roles = state["extracted_roles"] or ["Collaborator"] * size
    req_skills = state["extracted_skills"]
    pool = state["pool"]

    # Prefer Available students first, then verified proof-of-work endorsements & similarity
    min_score = 0.25 if not state["retried"] else 0.0
    eligible = [
        item for item in pool
        if item["similarity_score"] >= min_score
    ]
    eligible.sort(
        key=lambda item: (
            1 if "avail" in item["candidate"].get("availability", "").lower() else 0,
            1 if item["candidate"].get("verified_endorsements") else 0,
            item["similarity_score"],
        ),
        reverse=True,
    )

    selected: List[Dict[str, Any]] = []
    used_ids = set()
    for idx in range(size):
        target_role = roles[idx] if idx < len(roles) else f"Collaborator {idx + 1}"
        best = None
        for item in eligible:
            uid = item["candidate"]["user_id"]
            if uid not in used_ids:
                best = item
                break
        if best is None:
            break
        used_ids.add(best["candidate"]["user_id"])
        c = best["candidate"]
        cand_lower = {s.lower() for s in c.get("skills") or []}
        gaps = [sk for sk in req_skills if sk.lower() not in cand_lower]
        endorsed = c.get("verified_endorsements") or []
        reason = f"Assigned as {target_role} (match {int(best['similarity_score'] * 100)}%, {c.get('availability', 'Available')})"
        if best.get("skill_overlap"):
            reason += f"; matches {', '.join(best['skill_overlap'])}"
        if endorsed:
            reason += f"; verified in {', '.join(endorsed)}"
        selected.append({
            "role": target_role or _infer_role(c.get("skills") or [], c.get("major", "")),
            "user_id": c["user_id"],
            "full_name": c["full_name"],
            "major": c["major"],
            "university": c["university"],
            "availability": c["availability"],
            "skills": c.get("skills") or [],
            "match_score": best["similarity_score"],
            "verified_endorsements": endorsed,
            "reason": reason + ".",
            "skill_gaps": gaps,
        })

    trace.append(f"verify_and_rank: selected {len(selected)}/{size} teammates")
    return {
        **state,
        "selected_team": selected,
        "agent_trace": trace,
    }


def _should_retry(state: TeamAgentState) -> str:
    if len(state["selected_team"]) < state["team_size"] and state["attempts"] < 2:
        return "retry"
    return "draft"


def _draft_team_plan(state: TeamAgentState) -> TeamAgentState:
    trace = list(state["agent_trace"])
    selected = state["selected_team"]
    covered = {sk.lower() for m in selected for sk in m["skills"]}
    missing = [sk for sk in state["extracted_skills"] if sk.lower() not in covered]
    names = ", ".join(m["full_name"] for m in selected) or "teammates"
    default_invite = (
        f"Hi {names}! I'm forming a team for: \"{state['project_summary']}\" "
        f"Based on your skills and CollabHub profile, I'd love to invite you to collaborate. "
        f"Let me know if you're available to kick off this week!"
    )

    llm_used = state["llm_used"]
    grounded = True
    invite = default_invite

    llm = get_chat_llm()
    if llm is not None and selected:
        try:
            structured = llm.with_structured_output(DraftedInvite)
            drafted: DraftedInvite = structured.invoke([
                ("system", "Write a concise, friendly 2-3 sentence invite message referencing ONLY the provided team names, roles, and project summary."),
                ("human", f"Project: {state['project_summary']}\nMissing skills: {missing}\nTeam:\n{json.dumps([{'name': m['full_name'], 'role': m['role'], 'skills': m['skills']} for m in selected])}"),
            ])
            allowed = [m["full_name"] for m in selected] + [m["role"] for m in selected] + state["extracted_skills"]
            if check_grounding(drafted.draft_invite_message, allowed):
                invite = drafted.draft_invite_message
                llm_used = True
                trace.append("draft_team_plan (LLM): drafted invite & checked grounding")
            else:
                grounded = False
                trace.append("draft_team_plan: guardrail blocked ungrounded LLM draft, used template")
        except Exception as e:
            trace.append(f"draft_team_plan: fallback invite ({type(e).__name__})")
    else:
        trace.append("draft_team_plan (template): drafted grounded invite message")

    return {
        **state,
        "overall_skill_gaps": missing,
        "draft_invite_message": invite,
        "llm_used": llm_used,
        "grounded": grounded,
        "agent_trace": trace,
    }


def _build_graph():
    graph = StateGraph(TeamAgentState)
    graph.add_node("parse_project", _parse_project)
    graph.add_node("search_candidates", _search_candidates)
    graph.add_node("verify_and_rank", _verify_and_rank)
    graph.add_node("draft_team_plan", _draft_team_plan)

    graph.set_entry_point("parse_project")
    graph.add_edge("parse_project", "search_candidates")
    graph.add_edge("search_candidates", "verify_and_rank")
    graph.add_conditional_edges(
        "verify_and_rank",
        _should_retry,
        {
            "retry": "search_candidates",
            "draft": "draft_team_plan",
        },
    )
    graph.add_edge("draft_team_plan", END)
    return graph.compile()


_TEAM_AGENT = _build_graph()


def run_team_builder_agent(
    project_description: str,
    team_size: int,
    preferred_skills: List[str],
    candidates_by_id: Dict[int, Dict[str, Any]],
) -> Dict[str, Any]:
    start = time.perf_counter()
    final_state = _TEAM_AGENT.invoke({
        "project_description": project_description,
        "team_size": team_size,
        "preferred_skills": preferred_skills,
        "candidates_by_id": candidates_by_id,
        "project_summary": "",
        "extracted_roles": [],
        "extracted_skills": [],
        "pool": [],
        "selected_team": [],
        "overall_skill_gaps": [],
        "draft_invite_message": "",
        "attempts": 0,
        "retried": False,
        "llm_used": False,
        "grounded": True,
        "agent_trace": [],
    })
    latency_ms = round((time.perf_counter() - start) * 1000, 2)
    return {
        "project_summary": final_state["project_summary"],
        "extracted_roles": final_state["extracted_roles"],
        "extracted_skills": final_state["extracted_skills"],
        "team": final_state["selected_team"],
        "overall_skill_gaps": final_state["overall_skill_gaps"],
        "draft_invite_message": final_state["draft_invite_message"],
        "agent_trace": final_state["agent_trace"],
        "retried": final_state["retried"],
        "llm_used": final_state["llm_used"],
        "grounded": final_state["grounded"],
        "latency_ms": latency_ms,
    }
