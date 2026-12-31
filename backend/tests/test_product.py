from fastapi.testclient import TestClient
from app.main import create_app


def test_without_storage(tmp_path):
    path = tmp_path/"absent.db"
    api = TestClient(create_app(path))
    assert api.get("/api/health").json() == {"status":"ok"}
    assert api.get("/api/session").json()["permissions"] == []
    assert not path.exists()
