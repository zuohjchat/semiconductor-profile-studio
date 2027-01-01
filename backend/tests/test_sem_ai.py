import base64
import hashlib
import io
import json

from PIL import Image
from test_ai_gateway import URL, api, draft


def test_large_sem_cloud_replay(api, draft, monkeypatch):
    from app.profile import ai_router

    image = io.BytesIO()
    Image.new("L", (3000, 2200), 120).save(image, format="PNG", compress_level=0)
    data = "data:image/png;base64," + base64.b64encode(image.getvalue()).decode()
    assert len(data) > 8 * 1024**2
    doc = draft["document"]
    board = doc["artboards"][0]
    board["referenceImage"] = dict(dataUrl=data, name="private.png", x=0, y=0, w=600, h=440,
                                   opacity=1, rotation=0, locked=True, visible=True)
    doc["nodes"]["note"] = dict(id="note", type="callout", name="Label", x=20, y=20,
                                 tx=50, ty=40, text="Gate", visible=True, locked=False)
    board["nodeIds"].append("note")
    project = api.post("/api/profile/projects", json={"name": "P"}).json()
    saved = api.post("/api/profile/drawings", json={
        "projectId": project["id"], "document": doc, "name": "A",
    })
    assert saved.status_code == 201
    drawing = saved.json()
    assert api.post(URL, json=draft).status_code == 413
    path = f"/api/profile/drawings/{drawing['id']}"
    basis = dict(boardId="ab_1", sha256=hashlib.sha256(data.encode()).hexdigest())
    draft.update(drawingId=drawing["id"], baseEtag=drawing["workingEtag"], saved=True,
                 selectedIds=["note"], prompt="右移10px", images=[basis], document=dict(
                     activeArtboardId="ab_1", artboards=[dict(id="ab_1", nodeIds=board["nodeIds"])],
                     nodes={k: dict(id=k, type=v["type"]) for k, v in doc["nodes"].items()}))
    assert len(json.dumps(draft)) < 1024
    original = ai_router.propose

    async def inspect(context, local):
        assert context == dict(prompt=draft["prompt"], targets=[dict(id="note", type="callout")])
        return await original(context, local)

    monkeypatch.setattr(ai_router, "propose", inspect)
    for url in (URL, URL + "/check"):
        result = api.post(url, json=draft)
        assert result.status_code == 200
        assert result.json()["images"] == [basis]
        if url == URL:
            assert result.json()["operations"] == [dict(id="note", mode="add", field="tx", value=10, unit="px")]
        assert api.post(url, json=draft | {"images": [basis | {"sha256": "0" * 64}]}).status_code == 409
        assert api.post(url, json=draft | {"prompt": "data:image/png;base64,x"}).status_code == 422
    candidate = api.post(path + "/commands", json=dict(baseEtag=draft["baseEtag"], requestId="studio-123",
        commands=[dict(type="node.update", id="note", patch={"tx": 60})]))
    assert candidate.status_code == 201
    applied = api.post(path + "/candidates/" + candidate.json()["id"] + "/apply",
                       json={"expectedEtag": draft["baseEtag"]})
    assert applied.status_code == 200
    reopened = api.get(path).json()["document"]
    assert reopened["artboards"][0]["referenceImage"] == board["referenceImage"]
    assert reopened["nodes"]["note"]["tx"] == 60
    assert reopened["nodes"]["note"]["x"] == 20
    assert api.post(URL + "/check", json=draft).status_code == 409
