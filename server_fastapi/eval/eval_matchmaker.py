"""Compare retrieval methods. Usage: python eval/eval_matchmaker.py [--split dev|test]"""
import argparse
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.database import SessionLocal, init_db
from app.models import User
from app.retrieval import bm25_rank, rerank, rrf
from app.routers.matchmaker_router import _load_candidates_by_id
from app.seed import seed_database
from app.vector_engine import build_profile_document, get_students_collection, sync_students_index
from eval.metrics import mrr, ndcg_at_k, recall_at_k


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--split", default="dev", choices=["dev", "test"])
    split = args.parse_args().split

    init_db()
    with SessionLocal() as db:
        seed_database(db)
        people = _load_candidates_by_id(db)
        emails = {u.id: u.email for u in db.query(User)}
    docs = {i: build_profile_document(p) for i, p in people.items()}
    sync_students_index(list(people.values()))
    col = get_students_collection()

    def vector(q):
        found = col.query(query_texts=[q], n_results=col.count())["ids"][0]
        return [int(i) for i in found if int(i) in docs]

    def hybrid(q):
        return rrf(vector(q), bm25_rank(q, docs))

    methods = {"vector": vector, "bm25": lambda q: bm25_rank(q, docs), "hybrid": hybrid,
               "hybrid+rerank": lambda q: rerank(q, hybrid(q), docs)}
    cases = [c for c in json.loads((ROOT / "eval/queries.json").read_text()) if c["split"] == split]
    for run in methods.values():  # load models before timing
        run(cases[0]["query"])

    print(f"{len(cases)} {split} queries\n\n| Method | Recall@5 | MRR | nDCG@5 | p95 ms |\n|---|---|---|---|---|")
    for name, run in methods.items():
        rows = []
        for case in cases:
            start = time.perf_counter()
            ranked = [emails[i] for i in run(case["query"])]
            ms = (time.perf_counter() - start) * 1000
            rel = set(case["relevant"])
            rows.append((recall_at_k(ranked, rel), mrr(ranked, rel), ndcg_at_k(ranked, rel), ms))
        cols = list(zip(*rows))
        means = [sum(c) / len(c) for c in cols[:3]]
        p95 = sorted(cols[3])[int(0.95 * (len(rows) - 1))]
        print(f"| {name} | {means[0]:.3f} | {means[1]:.3f} | {means[2]:.3f} | {p95:.0f} |")


if __name__ == "__main__":
    main()
