from fastapi.testclient import TestClient
from app.main import create_app


def test_profile_health_and_session(tmp_path):
    path = tmp_path / "studio.db"
    api = TestClient(create_app(path))
    assert api.get("/api/health").json() == {"status": "ok"}
    session = api.get("/api/session").json()
    assert "profile:read" in session["permissions"]
    assert "profile:write" in session["permissions"]
    assert path.exists()
