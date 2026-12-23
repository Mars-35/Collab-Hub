from fastapi.testclient import TestClient

from app.main import app
from app.routers.chat_router import extract_skills


def test_skill_extraction():
    assert extract_skills("need ReactJS and postgres", ["React", "PostgreSQL", "Java"]) == ["React", "PostgreSQL"]


def test_private_routes_need_login():
    with TestClient(app) as client:
        assert client.get("/api/recruiter/scout").status_code == 401
        assert client.get("/api/messages").status_code == 401
