from app.retrieval import bm25_rank, rrf
from eval.metrics import mrr, ndcg_at_k, recall_at_k


def test_bm25_and_fusion():
    docs = {1: "Skills: Figma, CSS", 2: "Skills: Python, Docker."}
    assert bm25_rank("need docker help", docs) == [2]
    assert rrf([1, 2], [2])[0] == 2


def test_metrics():
    assert recall_at_k(["a", "b"], {"b"}) == 1.0
    assert mrr(["a", "b"], {"b"}) == 0.5
    assert ndcg_at_k(["b"], {"b"}) == 1.0
