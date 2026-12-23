"""Measure blocked attacks and false blocks."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from app.guardrails import check_message_safety

cases = json.loads((ROOT / "eval/guardrail_cases.json").read_text())
for label, attack in (("Attacks blocked", True), ("Normal text wrongly blocked", False)):
    group = [c for c in cases if c["attack"] == attack]
    blocked = [c for c in group if not check_message_safety(c["text"])[0]]
    print(f"{label}: {len(blocked)}/{len(group)}")
    for c in group:
        if (c in blocked) != attack:
            print("  wrong:", c["text"])
