"""Real semantic vector store backed by ChromaDB + local ONNX embeddings (384-D).

No external embedding API key is required: ChromaDB uses the local
all-MiniLM-L6-v2 ONNX model (downloaded once on first use).
"""
from __future__ import annotations

import time
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List, Tuple

import chromadb

VECTOR_DIM = 384
CHROMA_DIR = Path(__file__).resolve().parent.parent / "chroma_db"
COLLECTION_NAME = "collabhub_students"


@lru_cache(maxsize=1)
def _get_client() -> chromadb.ClientAPI:
    CHROMA_DIR.mkdir(parents=True, exist_ok=True)
    return chromadb.PersistentClient(path=str(CHROMA_DIR))


@lru_cache(maxsize=1)
def get_students_collection():
    client = _get_client()
    return client.get_or_create_collection(
        name=COLLECTION_NAME,
        metadata={"hnsw:space": "cosine"},
    )


def build_profile_document(user_data: Dict[str, Any]) -> str:
    skills = ", ".join(user_data.get("skills") or [])
    return (
        f"Name: {user_data.get('full_name', '')}. "
        f"Major: {user_data.get('major', '')}. "
        f"University: {user_data.get('university', '')}. "
        f"Availability: {user_data.get('availability', 'Available')}. "
        f"Skills: {skills}. "
        f"Bio: {user_data.get('bio', '')}"
    )


def upsert_student_vector(user_data: Dict[str, Any]) -> None:
    """Index or update a single student profile in ChromaDB."""
    col = get_students_collection()
    doc = build_profile_document(user_data)
    col.upsert(
        ids=[str(user_data["id"])],
        documents=[doc],
        metadatas=[{
            "user_id": int(user_data["id"]),
            "full_name": str(user_data.get("full_name", "")),
            "availability": str(user_data.get("availability", "Available")),
            "major": str(user_data.get("major", "")),
        }],
    )


def sync_students_index(students: List[Dict[str, Any]]) -> int:
    """Batch upsert student profiles into ChromaDB."""
    if not students:
        return 0
    col = get_students_collection()
    col.upsert(
        ids=[str(s["id"]) for s in students],
        documents=[build_profile_document(s) for s in students],
        metadatas=[{
            "user_id": int(s["id"]),
            "full_name": str(s.get("full_name", "")),
            "availability": str(s.get("availability", "Available")),
            "major": str(s.get("major", "")),
        } for s in students],
    )
    return len(students)


def search_similar_students(
    query_text: str,
    query_skills: List[str],
    candidates_by_id: Dict[int, Dict[str, Any]],
    top_k: int = 5,
) -> Tuple[List[Dict[str, Any]], float]:
    """Query ChromaDB cosine similarity and blend with exact skill overlap.

    Returns (ranked_results, latency_ms).
    """
    start = time.perf_counter()
    col = get_students_collection()

    if col.count() == 0 and candidates_by_id:
        sync_students_index(list(candidates_by_id.values()))

    if col.count() == 0:
        return [], 0.0

    combined_query = query_text.strip()
    if query_skills:
        combined_query += f" Required skills: {', '.join(query_skills)}."

    fetch_n = min(max(top_k * 3, 10), col.count())
    res = col.query(
        query_texts=[combined_query],
        n_results=fetch_n,
        include=["distances", "metadatas"],
    )

    set_query = {s.lower().strip() for s in query_skills if s.strip()}
    ids = res.get("ids", [[]])[0]
    distances = res.get("distances", [[]])[0]

    ranked: List[Dict[str, Any]] = []
    for raw_id, dist in zip(ids, distances):
        uid = int(raw_id)
        cand = candidates_by_id.get(uid)
        if not cand:
            continue

        # Chroma cosine distance is in [0, 2]; convert to similarity in [0, 1].
        semantic_sim = max(0.0, min(1.0, 1.0 - float(dist)))
        cand_skills = cand.get("skills") or []
        cand_skill_map = {s.lower().strip(): s for s in cand_skills}
        overlap = [cand_skill_map[k] for k in set_query if k in cand_skill_map]

        if set_query:
            skill_score = len(overlap) / len(set_query)
            final_score = 0.65 * semantic_sim + 0.35 * skill_score
        else:
            final_score = semantic_sim

        # Small verified proof-of-work boost (up to +0.08)
        endorsement_bonus = min(0.08, 0.02 * len(cand.get("verified_endorsements") or []))
        blended = round(min(1.0, final_score + endorsement_bonus), 4)

        ranked.append({
            "candidate": cand,
            "similarity_score": blended,
            "semantic_similarity": round(semantic_sim, 4),
            "skill_overlap": overlap,
        })

    ranked.sort(key=lambda x: x["similarity_score"], reverse=True)
    latency_ms = round((time.perf_counter() - start) * 1000, 2)
    return ranked[:top_k], latency_ms
