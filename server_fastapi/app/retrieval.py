"""BM25, reciprocal rank fusion and cross-encoder reranking."""
import re
from functools import lru_cache

from rank_bm25 import BM25Plus


def tokenize(text: str) -> list[str]:
    return [t.rstrip(".") for t in re.findall(r"[a-z0-9+#./]+", text.lower())]


def bm25_rank(query: str, docs: dict[int, str]) -> list[int]:
    ids = list(docs)
    words = set(tokenize(query))
    tokens = [tokenize(docs[i]) for i in ids]
    scores = BM25Plus(tokens).get_scores(list(words))
    hits = [(s, i) for s, i, t in zip(scores, ids, tokens) if words & set(t)]
    return [i for _, i in sorted(hits, key=lambda x: -x[0])]


def rrf(*rankings: list[int], k: int = 60) -> list[int]:
    scores: dict[int, float] = {}
    for ranking in rankings:
        for pos, item in enumerate(ranking, 1):
            scores[item] = scores.get(item, 0) + 1 / (k + pos)
    return sorted(scores, key=scores.get, reverse=True)


@lru_cache(maxsize=1)
def _encoder():
    from fastembed.rerank.cross_encoder import TextCrossEncoder
    return TextCrossEncoder(model_name="Xenova/ms-marco-MiniLM-L-6-v2")


def rerank(query: str, ids: list[int], docs: dict[int, str], top_n: int = 20) -> list[int]:
    head = ids[:top_n]
    scores = list(_encoder().rerank(query, [docs[i] for i in head]))
    return [i for _, i in sorted(zip(scores, head), key=lambda x: -x[0])] + ids[top_n:]
