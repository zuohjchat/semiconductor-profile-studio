"""Integration tests for Profile Studio V1.1 Wave 1 storage, revisions, isolation, and Headless Bridge."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from fastapi.testclient import TestClient

from app.main import create_app
from app.profile.core_runner import HeadlessCoreRunner
from app.profile.rule import CoreExecutionError


def _sample_doc(name: str = "SiC_650V_DTMOS", trench_h: int = 160) -> dict:
    return {
        "schemaVersion": "1.0.0",
        "id": "doc_test_1",
        "name": name,
        "updatedAt": "2027-01-01T00:00:00.000Z",
        "pubStyle": "corporate",
        "activeArtboardId": "ab_1",
        "artboards": [
            {
                "id": "ab_1",
                "name": "Baseline",
                "subtitle": "A-A'",
                "width": 840,
                "height": 520,
                "scaleMode": "engineering_schematic",
                "nodeIds": ["sub_1", "gate_tr"],
            }
        ],
        "nodes": {
            "sub_1": {
                "id": "sub_1", "type": "layer", "name": "Substrate",
                "x": 70, "y": 360, "w": 680, "h": 90, "mat": "substrate",
                "label": "N+ Sub", "thin": False, "visible": True, "locked": False,
                "provenance": {"source": "approved"},
            },
            "gate_tr": {
                "id": "gate_tr", "type": "trench", "name": "Gate Trench",
                "x": 340, "y": 120, "w": 100, "h": trench_h, "taper": 6, "radius": 12,
                "oxideThick": 10, "bottomEtch": False, "splitPoly": False,
                "oxideMat": "oxide", "fillMat": "poly_n", "lowerFillMat": "poly_p",
                "fillHeightRatio": 0.9, "visible": True, "locked": False,
                "provenance": {"source": "user_specified"},
            },
        },
        "bindings": [],
        "components": [],
        "provenance": {"source": "user_specified"},
    }


def test_projects_revisions_restore_and_conflict(tmp_path):
    api = TestClient(create_app(tmp_path / "studio.db"))

    # Schema via headless Node CLI
    schema = api.get("/api/profile/schema/commands")
    assert schema.status_code == 200
    assert any(c["type"] == "node.add" for c in schema.json()["commands"])

    # Create project & drawing (initializes v1 with trench_h=160)
    proj = api.post("/api/profile/projects", json={"name": "SiC 650V Gen3", "techTag": "SiC"}).json()
    drw = api.post("/api/profile/drawings", json={
        "projectId": proj["id"], "name": "Cell_A", "document": _sample_doc("Cell_A", trench_h=160),
    }).json()
    assert drw["currentRevNum"] == 1
    etag_v1 = drw["workingEtag"]

    # Ctrl+S working save updates etag AND updates mutable working revision v1 to 185
    saved = api.put(f"/api/profile/drawings/{drw['id']}", json={
        "expectedEtag": etag_v1, "document": _sample_doc("Cell_A", trench_h=185),
    })
    assert saved.status_code == 200
    etag_w2 = saved.json()["workingEtag"]
    assert etag_w2 != etag_v1

    # Dual-tab conflict: stale etag_v1 MUST return 409 with current server doc
    conflict = api.put(f"/api/profile/drawings/{drw['id']}", json={
        "expectedEtag": etag_v1, "document": _sample_doc("Cell_A", trench_h=210),
    })
    assert conflict.status_code == 409
    assert conflict.json()["code"] == "VERSION_CONFLICT"
    assert conflict.json()["current"]["document"]["nodes"]["gate_tr"]["h"] == 185

    # Ctrl+Shift+S with unsaved edit (210): freezes v1 at last saved 185, creates v2 with 210
    rev2 = api.post(f"/api/profile/drawings/{drw['id']}/revisions", json={
        "expectedEtag": etag_w2, "document": _sample_doc("Cell_A", trench_h=210),
        "note": "加深溝槽至 210", "requestId": "req_rev_2",
    })
    assert rev2.status_code == 201
    assert rev2.json()["revision"]["revNum"] == 2
    assert rev2.json()["drawing"]["document"]["nodes"]["gate_tr"]["h"] == 210
    etag_v2 = rev2.json()["drawing"]["workingEtag"]

    # Duplicate retry with IDENTICAL requestId + payload does NOT create v3
    rev2_dup = api.post(f"/api/profile/drawings/{drw['id']}/revisions", json={
        "expectedEtag": etag_w2, "document": _sample_doc("Cell_A", trench_h=210),
        "note": "加深溝槽至 210", "requestId": "req_rev_2",
    })
    assert rev2_dup.status_code == 201
    assert rev2_dup.json()["revision"]["revNum"] == 2

    # Reusing requestId with DIFFERENT payload MUST return 409 REQUEST_ID_CONFLICT
    rev2_mismatch = api.post(f"/api/profile/drawings/{drw['id']}/revisions", json={
        "expectedEtag": etag_w2, "document": _sample_doc("Cell_A", trench_h=220),
        "note": "不同內容重用 ID", "requestId": "req_rev_2",
    })
    assert rev2_mismatch.status_code == 409
    assert rev2_mismatch.json()["code"] == "REQUEST_ID_CONFLICT"

    # Restore v1 -> creates v3 whose ACTUAL content matches v1's last saved value (185, NOT 160)!
    restored = api.post(f"/api/profile/drawings/{drw['id']}/revisions/1/restore", json={
        "expectedEtag": etag_v2, "note": "回溯至 v1 基準",
    })
    assert restored.status_code == 201
    body = restored.json()
    assert body["revision"]["revNum"] == 3
    assert body["drawing"]["document"]["nodes"]["gate_tr"]["h"] == 185

    # v1 remains frozen at 185, v2 remains frozen at 210
    assert api.get(f"/api/profile/drawings/{drw['id']}/revisions/1").json()["document"]["nodes"]["gate_tr"]["h"] == 185
    assert api.get(f"/api/profile/drawings/{drw['id']}/revisions/2").json()["document"]["nodes"]["gate_tr"]["h"] == 210

    revs = api.get(f"/api/profile/drawings/{drw['id']}/revisions").json()["items"]
    assert [r["revNum"] for r in revs] == [3, 2, 1]


def test_wave1_legacy_sqlite_migration_and_concurrent_save(tmp_path):
    """Existing Wave 1 SQLite DBs without is_frozen/request_hash migrate seamlessly with zero data loss."""
    import json
    import sqlite3

    db_path = tmp_path / "legacy_wave1.db"
    conn = sqlite3.connect(str(db_path))
    conn.executescript("""
        CREATE TABLE profile_projects (
            id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '', tech_tag TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE profile_drawings (
            id TEXT PRIMARY KEY, project_id TEXT NOT NULL, owner TEXT NOT NULL, name TEXT NOT NULL,
            current_rev_num INTEGER NOT NULL DEFAULT 1, working_etag TEXT NOT NULL, working_json TEXT NOT NULL,
            thumbnail_svg TEXT NOT NULL DEFAULT '', node_count INTEGER NOT NULL DEFAULT 0,
            artboard_count INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE TABLE profile_revisions (
            id TEXT PRIMARY KEY, drawing_id TEXT NOT NULL, owner TEXT NOT NULL, rev_num INTEGER NOT NULL,
            note TEXT NOT NULL DEFAULT '', snapshot_json TEXT NOT NULL, thumbnail_svg TEXT NOT NULL DEFAULT '',
            request_id TEXT, created_at TEXT NOT NULL, UNIQUE(drawing_id, rev_num)
        );
        CREATE TABLE profile_candidates (
            id TEXT PRIMARY KEY, drawing_id TEXT NOT NULL, owner TEXT NOT NULL, base_etag TEXT NOT NULL,
            request_id TEXT, commands_json TEXT NOT NULL, candidate_json TEXT NOT NULL,
            summary_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL
        );
    """)
    doc160 = json.dumps(_sample_doc("Legacy_Cell", 160))
    doc190 = json.dumps(_sample_doc("Legacy_Cell", 190))
    conn.execute(
        "INSERT INTO profile_projects VALUES ('p_old','local:editor','Legacy Proj','','SiC','2027-01-01','2027-01-01')"
    )
    conn.execute(
        "INSERT INTO profile_drawings VALUES ('d_old','p_old','local:editor','Legacy_Cell',2,'etag_old',?,'',2,1,'2027-01-01','2027-01-01')",
        (doc190,),
    )
    conn.execute(
        "INSERT INTO profile_revisions VALUES ('r_1','d_old','local:editor',1,'v1',?,'',NULL,'2027-01-01')",
        (doc160,),
    )
    conn.execute(
        "INSERT INTO profile_revisions VALUES ('r_2','d_old','local:editor',2,'v2',?,'',NULL,'2027-01-01')",
        (doc190,),
    )
    conn.commit()
    conn.close()

    api = TestClient(create_app(db_path))
    drw = api.get("/api/profile/drawings/d_old").json()
    assert drw["currentRevNum"] == 2
    # v1 was auto-marked frozen; v2 is current mutable working rev
    saved = api.put("/api/profile/drawings/d_old", json={
        "expectedEtag": "etag_old", "document": _sample_doc("Legacy_Cell", 195),
    })
    assert saved.status_code == 200
    assert api.get("/api/profile/drawings/d_old/revisions/1").json()["document"]["nodes"]["gate_tr"]["h"] == 160
    assert api.get("/api/profile/drawings/d_old/revisions/2").json()["document"]["nodes"]["gate_tr"]["h"] == 195

    # Concurrent saves with the same etag: exactly one succeeds (200), one gets 409
    etag = saved.json()["workingEtag"]
    def _save(h_val: int):
        return api.put("/api/profile/drawings/d_old", json={
            "expectedEtag": etag, "document": _sample_doc("Legacy_Cell", h_val),
        }).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        codes = sorted(pool.map(_save, [201, 202]))
    assert codes == [200, 409]


def test_ai_command_bridge_isolation_and_atomic_errors(tmp_path):
    api = TestClient(create_app(tmp_path / "bridge.db"))
    proj = api.post("/api/profile/projects", json={"name": "AI Bridge Test"}).json()
    drw = api.post("/api/profile/drawings", json={
        "projectId": proj["id"], "name": "Bridge_Doc", "document": _sample_doc("Bridge_Doc", 160),
    }).json()
    base_etag = drw["workingEtag"]

    # 1. Valid head + invalid middle (delete protected node) + valid tail -> atomic 422, zero writes
    bad = api.post(f"/api/profile/drawings/{drw['id']}/commands", json={
        "baseEtag": base_etag,
        "commands": [
            {"type": "node.add", "node": {
                "id": "ai_imp_1", "type": "implant", "name": "AI P+", "x": 200, "y": 260,
                "w": 80, "h": 24, "radius": 8, "mat": "p_shield", "label": "P+", "visible": True, "locked": False,
            }},
            {"type": "node.delete", "ids": ["gate_tr"]},
            {"type": "node.add", "node": {
                "id": "ai_imp_2", "type": "implant", "name": "AI N+", "x": 300, "y": 260,
                "w": 80, "h": 24, "radius": 8, "mat": "n_source", "label": "N+", "visible": True, "locked": False,
            }},
        ],
    })
    assert bad.status_code == 422
    assert bad.json()["code"] == "PROVENANCE_PROTECTED"
    assert bad.json()["error"]["commandIndex"] == 1
    assert api.get(f"/api/profile/drawings/{drw['id']}/candidates").json()["items"] == []

    # 2. Valid AI command -> isolated candidate only (working doc untouched!) + requestId dedup
    cmds = [{"type": "node.add", "node": {
        "id": "ai_tr_new", "type": "trench", "name": "AI Candidate Trench",
        "x": 520, "y": 120, "w": 88, "h": 150, "taper": 5, "radius": 10,
        "oxideThick": 10, "bottomEtch": False, "splitPoly": False,
        "oxideMat": "oxide", "fillMat": "poly_n", "lowerFillMat": "poly_p",
        "fillHeightRatio": 0.9, "visible": True, "locked": False,
    }}]
    cand = api.post(f"/api/profile/drawings/{drw['id']}/commands", json={
        "baseEtag": base_etag, "commands": cmds, "requestId": "ai_req_1",
    })
    assert cand.status_code == 201
    c_body = cand.json()
    assert c_body["status"] == "pending"
    assert c_body["summary"]["createdIds"] == ["ai_tr_new"]
    assert c_body["document"]["nodes"]["ai_tr_new"]["provenance"]["source"] == "ai_candidate"

    # Working copy must still NOT contain ai_tr_new
    cur = api.get(f"/api/profile/drawings/{drw['id']}").json()
    assert "ai_tr_new" not in cur["document"]["nodes"]

    # Idempotent retry returns same candidate id
    cand_dup = api.post(f"/api/profile/drawings/{drw['id']}/commands", json={
        "baseEtag": base_etag, "commands": cmds, "requestId": "ai_req_1",
    })
    assert cand_dup.json()["id"] == c_body["id"]
    assert cand_dup.json()["deduplicated"] is True

    # Apply candidate atomically updates working copy
    applied = api.post(
        f"/api/profile/drawings/{drw['id']}/candidates/{c_body['id']}/apply",
        json={"expectedEtag": base_etag},
    )
    assert applied.status_code == 200
    adopted = applied.json()["drawing"]
    assert "ai_tr_new" in adopted["document"]["nodes"]
    assert adopted["workingEtag"] != base_etag
    rejected_discard = api.delete(f"/api/profile/drawings/{drw['id']}/candidates/{c_body['id']}")
    assert rejected_discard.status_code == 409
    assert api.get(f"/api/profile/drawings/{drw['id']}/candidates/{c_body['id']}").json()["status"] == "applied"
    assert api.get(f"/api/profile/drawings/{drw['id']}").json()["workingEtag"] == adopted["workingEtag"]


def test_cross_account_isolation_and_permissions(tmp_path, monkeypatch):
    db = tmp_path / "iso.db"
    # Editor creates a drawing
    monkeypatch.setenv("FOUNDRY_DEMO", "editor")
    editor_api = TestClient(create_app(db))
    proj = editor_api.post("/api/profile/projects", json={"name": "Secret SiC Project"}).json()
    drw = editor_api.post("/api/profile/drawings", json={
        "projectId": proj["id"], "name": "Confidential_Cell", "document": _sample_doc(),
    }).json()

    # Wrong X-Foundry-Context header rejected with 403
    bad_ctx = editor_api.get("/api/profile/projects", headers={"X-Foundry-Context": "wrong-ctx"})
    assert bad_ctx.status_code == 403

    # Reader (different owner + read-only) cannot see editor's data and cannot write
    monkeypatch.setenv("FOUNDRY_DEMO", "reader")
    reader_api = TestClient(create_app(db))
    assert reader_api.get("/api/profile/projects").json()["items"] == []
    assert reader_api.get(f"/api/profile/drawings/{drw['id']}").status_code == 404
    assert reader_api.post("/api/profile/projects", json={"name": "Nope"}).status_code == 403


def test_scale_10_projects_200_drawings_and_concurrent_headless(tmp_path):
    api = TestClient(create_app(tmp_path / "scale.db"))
    doc = _sample_doc("Scale_Base", 155)
    # Seed 10 projects x 20 drawings = 200 drawings directly via API
    proj_ids = []
    for p_idx in range(10):
        p = api.post("/api/profile/projects", json={
            "name": f"Project_{p_idx+1:02d}_SiC_Platform", "techTag": "SiC" if p_idx % 2 == 0 else "GaN",
        }).json()
        proj_ids.append(p["id"])
        for d_idx in range(20):
            res = api.post("/api/profile/drawings", json={
                "projectId": p["id"],
                "name": f"P{p_idx+1:02d}_D{d_idx+1:02d}_Trench_Profile_LongName",
                "document": doc,
            })
            assert res.status_code == 201

    assert len(api.get("/api/profile/projects").json()["items"]) == 10
    assert len(api.get("/api/profile/drawings").json()["items"]) == 200
    found = api.get("/api/profile/drawings", params={"q": "P07_D15"}).json()["items"]
    assert len(found) == 1 and found[0]["name"].startswith("P07_D15")

    # Concurrent headless Node invocations & timeout handling
    runner = HeadlessCoreRunner()
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lambda _: runner.get_schema(), range(4)))
    assert all(r["ok"] for r in results)

    # Timeout test with a tiny sleeping script
    slow_js = tmp_path / "slow.mjs"
    slow_js.write_text("setTimeout(() => console.log('{}'), 5000);", encoding="utf-8")
    slow_runner = HeadlessCoreRunner(cli_path=Path(slow_js), timeout_sec=0.15)
    try:
        slow_runner.invoke({"action": "schema"})
        assert False, "expected timeout"
    except CoreExecutionError as exc:
        assert exc.code == "CORE_TIMEOUT"
        assert exc.status_code == 504
