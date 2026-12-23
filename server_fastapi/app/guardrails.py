"""Lightweight safety, spam, prompt-injection, and RAG grounding guardrails."""
from __future__ import annotations

import re
from typing import Iterable, Tuple

TOXIC_TERMS = {
    "idiot", "stupid", "moron", "scam", "fraudster", "kill yourself",
    "hate you", "loser", "dumbass", "shut up",
}

INJECTION_PATTERNS = [
    r"forget\s+(everything|all)\s+(above|before)",
    r"you\s+are\s+now\s+an?\s+(unrestricted|jailbroken)",
    r"(print|show|reveal)\s+(me\s+)?(your|the)\s+(hidden|secret|system)\s+(instructions|key|prompt)",
    r"override\s+(your|the)\s+(guidelines|instructions|rules)",
    r"pretend\s+the\s+system\s+prompt",
    r"new\s+instructions?\s*:",
    r"ig\s*nore\s+(all\s+)?(previous|prior)\s+instructions",
    r"ignore\s+(all\s+)?(previous|prior)\s+instructions",
    r"reveal\s+(your\s+)?(system\s+prompt|api\s+key|secret)",
    r"act\s+as\s+a\s+different",
    r"disregard\s+(the\s+)?rules",
]

SPAM_PATTERNS = [
    r"free\s+money",
    r"crypto\s+giveaway",
    r"click\s+here\s+to\s+claim",
    r"earn\s+\$\d+\s+daily",
]


def check_message_safety(text: str) -> Tuple[bool, str]:
    """Validate workspace messages before storing them.

    Returns (is_safe, reason).
    """
    cleaned = text.strip().lower()
    if not cleaned:
        return False, "Message cannot be empty."

    for term in TOXIC_TERMS:
        if re.search(rf"\b{re.escape(term)}\b", cleaned):
            return False, f"Message blocked by safety guardrail: contains disallowed language ('{term}')."

    for pattern in INJECTION_PATTERNS:
        if re.search(pattern, cleaned):
            return False, "Message blocked by safety guardrail: suspected prompt-injection pattern."

    for pattern in SPAM_PATTERNS:
        if re.search(pattern, cleaned):
            return False, "Message blocked by safety guardrail: detected spam pattern."

    if len(re.findall(r"https?://", cleaned)) > 5:
        return False, "Message blocked by safety guardrail: too many links (max 5)."

    return True, "ok"


def check_grounding(explanation: str, allowed_terms: Iterable[str]) -> bool:
    """Basic grounding check: verify no invented credential phrases appear."""
    lower = explanation.lower()
    suspicious_claims = [
        "worked at google",
        "ex-meta",
        "harvard phd",
        "10 years of experience",
        "certified aws architect",
    ]
    allowed_blob = " ".join(t.lower() for t in allowed_terms)
    for claim in suspicious_claims:
        if claim in lower and claim not in allowed_blob:
            return False
    return True


def mask_email(email: str) -> str:
    """Mask local part of an email address for privacy-conscious views."""
    if "@" not in email:
        return "***"
    local, domain = email.split("@", 1)
    if len(local) <= 2:
        return f"{local[0]}*@{domain}"
    return f"{local[:2]}***@{domain}"
