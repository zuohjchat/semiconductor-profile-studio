from fastapi.testclient import TestClient
from app.main import create_app
from test_wave2_features import _rich_doc


SEARCH = "/api/profile/knowledge/search"
SOURCE = "/api/profile/knowledge/source"


def test_pinned_module_and_ranges(tmp_path, monkeypatch):
    db = tmp_path / "cards.db"
    api = TestClient(create_app(db))
    node = {"id": "gate", "type": "trench", "oxideMat": "oxide", "oxideThick": 42,
            "specs": {"t": {"min": 45, "max": 55, "unit": "nm"}}}
    payload = {"name": "etch", "techTag": "SiC_650V", "nodes": [node]}
    mid = api.post("/api/profile/modules", json=payload).json()["id"]
    url = f"{SOURCE}/module/{mid}/1"
    for q in ("0.05 μm", "50 nm", "55-65 nm", "0.045 µm"):
        body = api.get(SEARCH, params={"q": q, "cardsOnly": True, "spec": "t", "platform": "SiC",
                                       "structure": "trench", "material": "oxide"}).json()
        assert body["count"] == 1
        assert "區間重疊" in body["cards"][0]["reasons"][-1]
        assert "modules" not in body
    assert api.get(SEARCH, params={"voltage": "0.65 kV", "q": "50 nm"}).json()["count"] == 1
    for q in ("42 nm", "50 deg", "56-60 nm", "50V"):
        assert api.get(SEARCH, params={"q": q}).json()["count"] == 0
    assert api.get(SEARCH, params={"min": 55, "max": 45, "unit": "nm"}).status_code == 422
    assert "完全符合" in api.get(SEARCH, params={"min": 45, "max": 55, "unit": "nm"}).json()["cards"][0]["reasons"][0]
    node["specs"] = {}
    assert api.post(f"/api/profile/modules/{mid}/versions", json={"nodes": [node]}).status_code == 201
    assert api.get(SEARCH, params={"q": "50 nm"}).json()["count"] == 0
    assert api.get(SEARCH).json()["cards"][0]["version"] == 2
    assert api.get(url).json()["source"]["nodes"][0]["specs"]["t"]["min"] == 45
    schema_mid = api.post("/api/profile/modules", json={
        "name": "schema_only", "nodes": [{"id": "g", "type": "trench"}],
        "paramsSchema": {"tox": {"unit": "nm", "nominal": 50}},
    }).json()["id"]
    assert api.get(SEARCH, params={"q": "schema_only 50 nm"}).json()["count"] == 1
    assert api.post(f"/api/profile/modules/{schema_mid}/delist").status_code == 200
    monkeypatch.setenv("FOUNDRY_DEMO", "reader")
    reader = TestClient(create_app(db))
    assert reader.get(SEARCH).json()["count"] == 0
    assert reader.get(url).status_code == 404
    assert api.post(f"/api/profile/modules/{mid}/delist").status_code == 200
    assert api.get(url).status_code == 404
    assert api.get(SEARCH).json()["count"] == 0


def test_drawing_etag_and_sanitized_source(tmp_path, monkeypatch):
    db = tmp_path / "drawings.db"
    api = TestClient(create_app(db))
    project = api.post("/api/profile/projects", json={"name": "Private"}).json()
    drawing = api.post("/api/profile/drawings", json={
        "projectId": project["id"], "name": "My drawing", "document": _rich_doc(),
    }).json()
    url = f"{SOURCE}/drawing/{drawing['id']}/1"
    card = api.get(SEARCH, params={"q": "Private 50 nm"}).json()["cards"][0]
    assert api.get(url, params={"etag": "stale"}).status_code == 409
    assert api.get(url, params={"etag": card["etag"]}).json()["source"] == drawing["document"]
    template = api.post("/api/profile/templates", json={
        "scope": "site", "name": "Public", "drawingId": drawing["id"], "artboardIds": ["ab_1"],
    }).json()
    monkeypatch.setenv("FOUNDRY_DEMO", "reader")
    reader = TestClient(create_app(db))
    assert reader.get(url, params={"etag": card["etag"]}).status_code == 404
    result = reader.get(SEARCH).json()
    assert result["count"] == 1
    assert result["cards"][0]["kind"] == "template"
    assert "hidden_note" not in str(result)
    source = reader.get(f"{SOURCE}/template/{template['id']}/1").json()["source"]
    assert "hidden_note" not in source["nodes"]


def test_authorized_retrieval_benchmark(tmp_path):
    """Run with -s to record local HTTP cost. No provider usage is available."""
    from statistics import median
    from time import perf_counter

    api = TestClient(create_app(tmp_path / "bench.db"))
    for name, spec in [
        ("point", {"unit": "um", "nominal": 0.05}),
        ("band", {"unit": "nm", "min": 45, "max": 55}),
        ("absent", {}),
        ("angle", {"unit": "deg", "nominal": 50}),
    ]:
        response = api.post("/api/profile/modules", json={
            "name": name, "nodes": [{"id": "gate", "type": "trench", "oxideThick": 50, "specs": {"t": spec}}],
        })
        assert response.status_code == 201
    tasks = {"0.05 μm": {"point", "band"}, "50 nm": {"point", "band"}, "55 nm": {"band"},
             "56 nm": set(), "50 deg": {"angle"}, "0 nm": set()}
    for mode in ("index", "card", "full"):
        hits = correct = size = 0
        elapsed = []
        for query, expected in tasks.items():
            start = perf_counter()
            response = api.get(SEARCH, params={"q": query, "indexOnly": mode == "index", "cardsOnly": True})
            size += len(response.content)
            rows = response.json()["items" if mode == "index" else "cards"]
            if mode == "full":
                for row in rows:
                    full = api.get(f"{SOURCE}/module/{row['id']}/{row['version']}")
                    size += len(full.content)
                    assert full.json()["card"]["name"] == row["name"]
            elapsed.append((perf_counter() - start) * 1000)
            result = {row["name"] for row in rows}
            hits += len(result & expected)
            correct += int(result == expected)
        print(f"{mode} hits={hits}/6 exact={correct}/6 median={median(elapsed):.2f}ms bytes={size} tokens=N/A")
        assert hits == correct == 6
