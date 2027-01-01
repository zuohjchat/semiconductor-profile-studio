import asyncio
import json

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.main import create_app
from app.profile import ai_gateway, ai_router
from test_profile_api import _sample_doc


URL = "/api/profile/ai-draft"


@pytest.fixture
def api(tmp_path, monkeypatch):
    for name in ("MODE", "URL", "MODEL", "KEY", "TIMEOUT_SECONDS"):
        monkeypatch.delenv("PROFILE_AI_" + name, raising=False)
    monkeypatch.setenv("PROFILE_AI_MODE", "stub")
    return TestClient(create_app(tmp_path / "test.db"))


@pytest.fixture
def draft():
    return dict(requestId="req_1", boardId="ab_1", document=_sample_doc(), selectedIds=["gate_tr"],
                prompt="右移10px 圓角設為5px 填充材料改為oxide")


def test_stub_does_not_persist(api, draft):
    res = api.post(URL, json=draft)
    assert res.status_code == 200
    assert res.json()["requestId"] == draft["requestId"]
    assert [op["field"] for op in res.json()["operations"]] == ["x", "radius", "fillMat"]
    assert "usage" not in res.json()
    draft.update(selectedIds=[], prompt="建立溝槽深200px")
    assert "寬度" in api.post(URL, json=draft).json()["clarification"]
    draft.update(prompt="建立溝槽寬100px 深200px")
    op, = api.post(URL, json=draft).json()["operations"]
    assert (op["id"], op["width"], op["value"]) == ("@new", 100, 200)
    assert api.get("/api/profile/drawings").json()["items"] == []


def test_apply_rechecks_access_and_etag(api, draft):
    project = api.post("/api/profile/projects", json={"name": "P"}).json()
    drawing = api.post("/api/profile/drawings", json={
        "projectId": project["id"], "document": draft["document"], "name": "A",
    }).json()
    draft.update(drawingId=drawing["id"], baseEtag=drawing["workingEtag"])
    assert api.post(URL, json=draft).status_code == 200
    assert api.post(URL + "/check", json=draft).status_code == 200
    assert api.post(URL + "/check", json=draft | {"baseEtag": "old"}).status_code == 409
    for path in (URL, URL + "/check"):
        assert api.post(path, json=draft | {"drawingId": "unknown"}).status_code == 404
        assert api.post(path, json=draft | {"source": {"id": "missing", "version": 1}}).status_code == 404
        assert api.post(path, json=draft | {"selectedIds": ["unknown"]}).status_code == 409
        assert api.post(path, json=draft | {"boardId": "other"}).status_code == 409
        assert api.post(path, json=draft | {"model": "override"}).status_code == 422


def test_reader_denied(tmp_path, monkeypatch, draft):
    monkeypatch.setenv("FOUNDRY_DEMO", "reader")
    client = TestClient(create_app(tmp_path / "test.db"))
    for path in (URL, URL + "/check"):
        assert client.post(path, json=draft).status_code == 403


def test_module_version_rechecked(api, draft):
    payload = {"name": "trench", "nodes": [draft["document"]["nodes"]["gate_tr"]]}
    mid = api.post("/api/profile/modules", json=payload).json()["id"]
    draft.update(selectedIds=[], source={"id": mid, "version": 1}, prompt="使用模組")
    response = api.post(URL, json=draft).json()
    assert response["operations"] == [{"id": "@new", "field": "module", "value": mid}]
    assert response["basis"]["source"] == draft["source"]
    assert api.post(f"/api/profile/modules/{mid}/delist").status_code == 200
    assert api.post(URL + "/check", json=draft).status_code == 404


def test_cloud_module_candidate_checks_exact_version_and_delisting(api, draft):
    project = api.post("/api/profile/projects", json={"name": "P"}).json()
    initial = api.post("/api/profile/drawings", json={
        "projectId": project["id"], "document": draft["document"], "name": "A",
    }).json()
    path = f"/api/profile/drawings/{initial['id']}"
    node = draft["document"]["nodes"]["gate_tr"] | {"provenance": {"source": "ai_candidate"}}
    mid = api.post("/api/profile/modules", json={"name": "M", "nodes": [node]}).json()["id"]
    version = api.get(f"/api/profile/knowledge/source/module/{mid}/1").json()["source"]
    cmd = dict(type="module.insert", moduleName="M", moduleId=mid, versionNum=1, mode="pinned",
               nodes=version["nodes"], bindings=version["bindings"], x=490, y=120)
    payload = dict(baseEtag=initial["workingEtag"], requestId="studio-123")
    for patch in ({"nodes": [node | {"w": 1}]}, {"moduleId": "private"}, {"versionNum": 3},
                  {"bindings": [{"id": "fake"}]}, {"moduleName": "other"}):
        assert api.post(path + "/commands", json=payload | {"commands": [cmd | patch]}).status_code == 404
    payload["commands"] = [cmd]
    candidate = api.post(path + "/commands", json=payload)
    assert candidate.status_code == 201, candidate.text[:300]
    url = f"{path}/candidates/{candidate.json()['id']}"
    assert api.get(url).status_code == 200
    assert api.post(f"/api/profile/modules/{mid}/delist").status_code == 200
    assert api.post(path + "/commands", json=payload).status_code == 404
    assert api.get(url).status_code == 404
    assert api.post(url + "/apply", json={"expectedEtag": initial["workingEtag"]}).status_code == 404
    assert api.get(path).json()["workingEtag"] == initial["workingEtag"]


def test_stub_relative_and_dependencies(api, draft):
    ops = api.post(URL, json=draft | {"prompt": "相依測試"}).json()["operations"]
    assert len(ops) == 3 and ops[1]["dependsOn"] == ["g1"]
    relative = api.post(URL, json=draft | {"prompt": "加深20%"}).json()["operations"]
    assert relative == [{"id": "gate_tr", "field": "h", "value": 20, "mode": "percent"}]
    style = api.post(URL, json=draft | {"selectedIds": [], "prompt": "字級設為16"}).json()["operations"]
    assert style == [{"id": "@board", "field": "fontSize", "value": 16}]
    for board_prompt in ("建立溝槽寬100px 深200px", "字級設為16", "隱藏圖例"):
        res = api.post(URL, json=draft | {"prompt": board_prompt})
        assert res.status_code == 200 and res.json()["clarification"]


def test_fails_closed(api, draft, monkeypatch):
    for prompt in ("模擬非法命令", "模擬失敗"):
        assert api.post(URL, json=draft | {"prompt": prompt}).status_code == 502
    monkeypatch.setenv("PROFILE_AI_TIMEOUT_SECONDS", "1")
    assert api.post(URL, json=draft | {"prompt": "模擬逾時"}).status_code == 504
    with pytest.raises(HTTPException) as exc:
        asyncio.run(ai_gateway.propose({}, local=False))
    assert exc.value.status_code == 503
    monkeypatch.delenv("PROFILE_AI_MODE")
    assert api.post(URL, json=draft).status_code == 503
    monkeypatch.setenv("PROFILE_AI_MODE", "studio-v1")
    assert api.post(URL, json=draft).status_code == 503


def test_contract_minimal_input_redaction_and_scope(api, draft, monkeypatch, caplog):
    marker = "private-test-marker"
    monkeypatch.setenv("PROFILE_AI_MODE", "studio-v1")
    monkeypatch.setenv("PROFILE_AI_URL", "https://relay.invalid/proposal")
    monkeypatch.setenv("PROFILE_AI_KEY", marker)
    monkeypatch.setenv("PROFILE_AI_MODEL", "text-model")
    op = dict(id="gate_tr", field="x", mode="add", value=10, unit="px")
    response = dict(operations=[op], usage={"inputTokens": 12, "outputTokens": 9})

    def handle(request):
        assert request.headers["X-Studio-Key"] == marker
        assert marker.encode() not in request.content
        assert b"sub_1" not in request.content
        payload = json.loads(request.content)
        assert payload["model"] == "text-model"
        assert payload["input"] == {"prompt": draft["prompt"], "targets": [{"id": "gate_tr", "type": "trench"}]}
        return httpx.Response(200, json=response)

    original = httpx.AsyncClient
    monkeypatch.setattr(ai_gateway.httpx, "AsyncClient",
                        lambda **kw: original(transport=httpx.MockTransport(handle), **kw))
    assert api.post(URL, json=draft).json()["usage"] == response["usage"]
    for patch in ({"id": "sub_1"}, {"value": marker}, {"field": "node.update"}, {"patch": {}}):
        response["operations"] = [op | patch]
        res = api.post(URL, json=draft)
        assert res.status_code == 502
        assert marker not in res.text
    assert marker not in caplog.text


def test_disconnect_cancels_inflight(monkeypatch):
    class Request:
        class state:
            user = {"local": True}

        async def is_disconnected(self):
            await asyncio.sleep(0)
            return True

    stopped = []

    async def pending(*args):
        try:
            await asyncio.sleep(60)
        finally:
            stopped.append(True)

    monkeypatch.setattr(ai_router, "propose", pending)
    with pytest.raises(HTTPException) as exc:
        asyncio.run(ai_router.cancellable(Request(), {}))
    assert exc.value.status_code == 499 and stopped == [True]
