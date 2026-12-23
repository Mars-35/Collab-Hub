import math


def recall_at_k(ranked, relevant, k=5):
    # Capped at k, so a query with many correct students can still score 1.0
    return len(set(ranked[:k]) & relevant) / min(len(relevant), k)


def mrr(ranked, relevant):
    return next((1 / i for i, x in enumerate(ranked, 1) if x in relevant), 0.0)


def ndcg_at_k(ranked, relevant, k=5):
    dcg = sum(1 / math.log2(i + 1) for i, x in enumerate(ranked[:k], 1) if x in relevant)
    ideal = sum(1 / math.log2(i + 1) for i in range(1, min(len(relevant), k) + 1))
    return dcg / ideal
