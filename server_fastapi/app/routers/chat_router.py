"""Live BYOK multi-LLM chatbot endpoint + legacy teammate-finder chat compatibility."""
import ipaddress
import re
from typing import Literal, Optional
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app import ingestion
from app.auth import get_optional_user
from app.database import get_db
from app.guardrails import check_message_safety
from app.models import User
from app.prompts import COLLABHUB_SYSTEM_PROMPT
from app.routers.matchmaker_router import _load_candidates_by_id
from app.vector_engine import search_similar_students

router = APIRouter(prefix="/api/chat", tags=["AI Assistant"])

ALIASES = {
    "reactjs": "react",
    "react.js": "react",
    "postgres": "postgresql",
    "ml": "machine learning",
    "k8s": "kubernetes",
}
LIKE_ME = re.compile(r"\b(like me|like-minded|like minded|similar to me|my skills|my interests)\b", re.I)

PROVIDER_BASE_URLS = {
    "groq": "https://api.groq.com/openai/v1",
    "openai": "https://api.openai.com/v1",
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai/",
    "openrouter": "https://openrouter.ai/api/v1",
    "ollama": "http://localhost:11434/v1",
}


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., max_length=20000)


class LiveLLMRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=8000)
    provider: str = Field("groq", max_length=40)
    model: str = Field(..., min_length=1, max_length=200)
    api_key: str = Field("", max_length=1000)
    base_url: Optional[str] = Field(None, max_length=500)
    system_prompt: Optional[str] = Field(
        COLLABHUB_SYSTEM_PROMPT,
        max_length=8000,
    )
    temperature: float = Field(0.5, ge=0.0, le=2.0)
    history: list[ChatMessage] = Field(default_factory=list, max_length=20)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=500)
    history: list[str] = Field(default_factory=list, max_length=6)


def _validate_base_url(url: str) -> str:
    cleaned = url.strip()
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise HTTPException(status_code=400, detail="Base URL must start with http:// or https://")

    host = parsed.hostname.lower()
    # Block cloud metadata endpoints (SSRF protection) while allowing public APIs & localhost Ollama
    if host in ("169.254.169.254", "metadata.google.internal"):
        raise HTTPException(status_code=400, detail="Disallowed base URL host.")
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_link_local:
            raise HTTPException(status_code=400, detail="Disallowed link-local base URL host.")
    except ValueError:
        pass
    return cleaned


@router.post("/ask")
def ask_live_llm(req: LiveLLMRequest):
    """Call any OpenAI-compatible LLM live using the user's own API key (never stored or logged)."""
    provider_key = req.provider.strip().lower()
    base_url = (req.base_url or "").strip() or PROVIDER_BASE_URLS.get(provider_key, "")
    if not base_url:
        raise HTTPException(status_code=400, detail="Please specify a Base URL for this provider.")
    base_url = _validate_base_url(base_url)

    is_local_ollama = provider_key == "ollama" or base_url.startswith(("http://localhost", "http://127.0.0.1"))
    api_key = req.api_key.strip()
    if not api_key:
        if is_local_ollama:
            api_key = "ollama"
        else:
            raise HTTPException(status_code=400, detail="Please enter your API key in assistant settings.")

    model = req.model.strip()
    if not model:
        raise HTTPException(status_code=400, detail="Please enter a model name.")

    messages = []
    if req.system_prompt and req.system_prompt.strip():
        messages.append(("system", req.system_prompt.strip()))
    for item in req.history[-12:]:
        role = "human" if item.role == "user" else "ai"
        messages.append((role, item.content))
    messages.append(("human", req.message.strip()))

    try:
        llm = ChatOpenAI(
            api_key=api_key,
            model=model,
            base_url=base_url,
            temperature=req.temperature,
            timeout=60,
            max_retries=1,
        )
        reply = llm.invoke(messages)
        content = reply.content if isinstance(reply.content, str) else str(reply.content)
        usage = {}
        if getattr(reply, "response_metadata", None):
            tu = reply.response_metadata.get("token_usage") or reply.response_metadata.get("usage")
            if isinstance(tu, dict):
                usage = {
                    k: tu[k]
                    for k in ("prompt_tokens", "completion_tokens", "total_tokens")
                    if k in tu
                }
        return {
            "reply": content.strip(),
            "model": model,
            "provider": provider_key,
            "usage": usage,
        }
    except Exception as exc:
        msg = str(exc)
        # Never echo back any user API key
        if api_key and len(api_key) >= 6:
            msg = msg.replace(api_key, "***")
        low = msg.lower()
        if "401" in msg or "invalid api key" in low or "authentication" in low or "unauthorized" in low:
            raise HTTPException(status_code=401, detail="Authentication failed — check your API key.")
        if "404" in msg or "model" in low and ("not found" in low or "does not exist" in low):
            raise HTTPException(status_code=404, detail=f"Model '{model}' not found for this provider.")
        if "429" in msg or "rate limit" in low or "quota" in low:
            raise HTTPException(status_code=429, detail="Rate limit or quota reached on your API key.")
        raise HTTPException(status_code=502, detail=f"Provider error: {msg[:240]}")


def extract_skills(text: str, vocabulary: list[str]) -> list[str]:
    low = text.lower()
    for alias, real in ALIASES.items():
        low = re.sub(rf"(?<!\w){re.escape(alias)}(?!\w)", real, low)
    return [s for s in vocabulary if re.search(rf"(?<!\w){re.escape(s.lower())}(?!\w)", low)]


@router.post("")
def chat(
    req: ChatRequest,
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(get_optional_user),
):
    safe, reason = check_message_safety(req.message)
    if not safe:
        raise HTTPException(status_code=400, detail=reason)

    candidates = _load_candidates_by_id(db)
    if user:
        candidates.pop(user.id, None)
    vocabulary = sorted({s for c in candidates.values() for s in c["skills"]})
    text = " ".join([*[h[:500] for h in req.history], req.message])
    skills = extract_skills(text, vocabulary)
    query = text

    if LIKE_ME.search(req.message):
        if not user:
            return {"reply": "Sign in so I can compare others with your profile.", "matches": []}
        skills = sorted(set(skills) | set(user.skills or []))
        query = f"{text} {user.bio or ''}"

    if not skills and len(req.message.split()) < 4:
        return {
            "reply": "What would you like to build, or which skills should your teammate have?",
            "matches": [],
        }

    ranked, _ = search_similar_students(query, skills, candidates, top_k=3)
    matches = []
    for item in ranked:
        c, shared = item["candidate"], item["skill_overlap"]
        why = f"Shares {', '.join(shared)}" if shared else "Profile is close to your description"
        if c["verified_endorsements"]:
            why += f"; peer-verified in {', '.join(c['verified_endorsements'])}"
        proof = ingestion.evidence(c["user_id"], shared) if user and shared else ""
        matches.append({
            "evidence": proof,
            "user_id": c["user_id"],
            "full_name": c["full_name"],
            "major": c["major"],
            "university": c["university"],
            "availability": c["availability"],
            "why": why,
        })
    reply = "Here are the closest matches. Add more detail to narrow them." if matches else "I found no matches yet. Try naming a skill."
    return {"reply": reply, "matches": matches}
