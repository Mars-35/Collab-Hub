"""LangGraph review loop: pause for approval, replace only the rejected member."""
from typing import TypedDict

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt


class ReviewState(TypedDict):
    owner: int
    team: list[int]
    pool: list[int]
    rejected: list[int]
    done: bool


def review(state: ReviewState):
    reject = interrupt({"team": state["team"]})  # False means approve
    if reject is False:
        return {"done": True}
    if reject not in state["team"]:
        return {}
    used = {*state["team"], *state["rejected"]}
    spare = next((i for i in state["pool"] if i not in used), None)
    team = [spare if i == reject else i for i in state["team"]]
    return {"team": [i for i in team if i is not None], "rejected": [*state["rejected"], reject]}


builder = StateGraph(ReviewState)
builder.add_node("review", review)
builder.add_edge(START, "review")
builder.add_conditional_edges("review", lambda s: END if s["done"] else "review")
graph = builder.compile(checkpointer=MemorySaver())


def config(thread_id: str):
    return {"configurable": {"thread_id": thread_id}}


def start(thread_id: str, owner: int, team: list[int], pool: list[int]):
    graph.invoke({"owner": owner, "team": team, "pool": pool, "rejected": [], "done": False}, config(thread_id))


def decide(thread_id: str, reject: int | None):
    graph.invoke(Command(resume=False if reject is None else reject), config(thread_id))
    return graph.get_state(config(thread_id)).values
