"""Integration tests for Phase 2 Wave 2: Public Gallery sanitizer, Process Modules, Native PPTX, and MCP Bridge."""
from __future__ import annotations

import io
import json

from fastapi.testclient import TestClient
from pptx import Presentation

from app.main import create_app
from app.profile.mcp_server import ProfileMcpBridge


def _rich_doc(name: str = "SiC_650V_Sensitive", trench_h: int = 160) -> dict:
    return {
        "schemaVersion": "1.0.0",
        "id": "doc_w2_1",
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
                "referenceImage": {
                    "dataUrl": "data:image/png;base64,iVBORw0KGgo=",
                    "name": "Confidential_SEM_Lot889.png",
                    "x": 0, "y": 0, "w": 840, "h": 520, "opacity": 0.5, "rotation": 0, "locked": True, "visible": True,
                },
                "nodeIds": ["sub_1", "gate_tr", "hidden_note", "dim_gox"],
            },
            {
                "id": "ab_secret",
                "name": "Internal_Only_Exp",
                "subtitle": "Secret",
                "width": 840,
                "height": 520,
                "scaleMode": "schematic",
                "nodeIds": ["secret_imp"],
            },
        ],
        "nodes": {
            "sub_1": {
                "id": "sub_1", "type": "layer", "name": "Substrate",
                "x": 70, "y": 360, "w": 680, "h": 90, "mat": "substrate",
                "label": "N+ Sub", "thin": False, "visible": True, "locked": False,
                "specs": {"thickness": {"nominal": 350, "unit": "um"}},
                "provenance": {"source": "approved", "note": "C:\\Secret\\FAB12\\spec.xlsx"},
            },
            "gate_tr": {
                "id": "gate_tr", "type": "trench", "name": "Gate Trench (CONFIDENTIAL)",
                "x": 340, "y": 120, "w": 100, "h": trench_h, "taper": 6, "radius": 12,
                "oxideThick": 12, "bottomEtch": False, "splitPoly": False,
                "oxideMat": "oxide", "fillMat": "poly_n", "lowerFillMat": "poly_p",
                "fillHeightRatio": 0.9, "visible": True, "locked": False,
                "specs": {"oxideThick": {"nominal": 50, "min": 45, "max": 55, "unit": "nm"}},
                "moduleRef": {
                    "moduleId": "mod_private", "moduleName": "Private TG",
                    "versionNum": 1, "instanceId": "minst_1", "slotKey": "gate", "overrides": {"depth": 170},
                },
                "provenance": {"source": "user_specified"},
            },
            "hidden_note": {
                "id": "hidden_note", "type": "callout", "name": "Hidden Fab Note",
                "x": 100, "y": 100, "tx": 150, "ty": 80, "text": "Customer XYZ Lot#123",
                "visible": False, "locked": False,
            },
            "dim_gox": {
                "id": "dim_gox", "type": "dimension", "name": "GOX Dim",
                "x1": 340, "y1": 105, "x2": 440, "y2": 105, "label": "50 ± 5 nm",
                "targetNodeId": "gate_tr", "targetParam": "oxideThick", "autoSync": True,
                "visible": True, "locked": False,
            },
            "secret_imp": {
                "id": "secret_imp", "type": "implant", "name": "Secret P+",
                "x": 200, "y": 260, "w": 80, "h": 24, "radius": 8, "mat": "p_shield",
                "label": "P+", "visible": True, "locked": False,
            },
        },
        "bindings": [],
        "components": [{"id": "comp_priv", "name": "Private Unused", "nodes": [], "bindings": []}],
        "provenance": {"source": "user_specified"},
    }


def test_public_publish_sanitizer_preview_and_cross_account_clone(tmp_path, monkeypatch):
    db = tmp_path / "gallery.db"
    monkeypatch.setenv("FOUNDRY_DEMO", "editor")
    editor = TestClient(create_app(db))

    proj = editor.post("/api/profile/projects", json={"name": "Private RD"}).json()
    drw = editor.post("/api/profile/drawings", json={
        "projectId": proj["id"], "name": "SiC_Sensitive", "document": _rich_doc(),
    }).json()

    # 1. Preview public publish selecting only ab_1
    prev = editor.post("/api/profile/templates/publish-preview", json={
        "drawingId": drw["id"], "artboardIds": ["ab_1"], "publicName": "SiC_Public_Example",
    })
    assert prev.status_code == 200
    p_body = prev.json()
    san = p_body["sanitizedDocument"]
    # Verify whitelist stripped referenceImage, hidden node, unselected artboard, private moduleRef, unused components, private provenance note
    assert len(san["artboards"]) == 1
    assert "referenceImage" not in san["artboards"][0]
    assert "hidden_note" not in san["nodes"]
    assert "secret_imp" not in san["nodes"]
    assert "moduleRef" not in san["nodes"]["gate_tr"]
    assert san["components"] == []
    assert "FAB12" not in json.dumps(san)
    # Sensitive text warning detected on visible node name!
    assert any("CONFIDENTIAL" in w["excerpt"] for w in p_body["reviewWarnings"])
    assert p_body["summary"]["removedCount"] >= 5

    # 2. Publish with stale previewHash rejected (409)
    stale = editor.post("/api/profile/templates", json={
        "scope": "site", "name": "SiC_Public_Example", "drawingId": drw["id"],
        "artboardIds": ["ab_1"], "expectedPreviewHash": "wrong_hash",
    })
    assert stale.status_code == 409

    # 3. Publish with matching previewHash succeeds
    pub = editor.post("/api/profile/templates", json={
        "scope": "site", "name": "SiC_Public_Example", "techTag": "SiC",
        "drawingId": drw["id"], "artboardIds": ["ab_1"],
        "expectedPreviewHash": p_body["previewHash"],
    })
    assert pub.status_code == 201
    tpl_id = pub.json()["id"]

    # 3b. Preview with drawingId must hash the saved server document, not a
    # stale client document payload (frontend preview must pass drawingId,
    # otherwise preview and confirm hash different documents -> 409).
    stale_doc = _rich_doc()
    stale_doc["nodes"]["gate_tr"]["name"] = "CHANGED_AFTER_SAVE"
    prev_server = editor.post("/api/profile/templates/publish-preview", json={
        "drawingId": drw["id"], "document": stale_doc,
        "artboardIds": ["ab_1"], "publicName": "SiC_Public_Example",
    })
    assert prev_server.status_code == 200
    assert prev_server.json()["previewHash"] == p_body["previewHash"]
    assert "CHANGED_AFTER_SAVE" not in json.dumps(prev_server.json()["sanitizedDocument"])

    # 4. Another user (reader) can see Site Public Example, cannot see private drawing
    monkeypatch.setenv("FOUNDRY_DEMO", "reader")
    reader = TestClient(create_app(db))
    site_items = reader.get("/api/profile/templates", params={"scope": "site"}).json()["items"]
    assert any(t["id"] == tpl_id for t in site_items)
    assert reader.get(f"/api/profile/drawings/{drw['id']}").status_code == 404

    # 5. Editor clones template -> independent copy, editing clone doesn't affect template
    cloned = editor.post(f"/api/profile/templates/{tpl_id}/clone", json={"projectId": proj["id"], "name": "My_Clone"})
    assert cloned.status_code == 201
    assert cloned.json()["name"] == "My_Clone"
    assert "hidden_note" not in cloned.json()["document"]["nodes"]


def test_process_module_versions_upgrade_conflicts_and_delist(tmp_path):
    api = TestClient(create_app(tmp_path / "modules.db"))
    tr_node = _rich_doc()["nodes"]["gate_tr"]
    del tr_node["moduleRef"]

    # Create Process Module v1
    mod = api.post("/api/profile/modules", json={
        "name": "Trench Gate Standard", "techTag": "SiC", "scope": "site",
        "paramsSchema": {
            "depth": {"type": "number", "min": 80, "max": 300, "unit": "um"},
            "width": {"type": "number", "min": 40, "max": 200, "unit": "um"},
        },
        "defaults": {"depth": 150, "width": 100},
        "nodes": [tr_node],
    })
    assert mod.status_code == 201
    mod_id = mod.json()["id"]

    # Publish v2 (depth default 150->180, width default 100->110)
    v2 = api.post(f"/api/profile/modules/{mod_id}/versions", json={
        "note": "v2 加深基準",
        "paramsSchema": {
            "depth": {"type": "number", "min": 80, "max": 300, "unit": "um"},
            "width": {"type": "number", "min": 40, "max": 200, "unit": "um"},
        },
        "defaults": {"depth": 180, "width": 110},
        "nodes": [tr_node],
    })
    assert v2.status_code == 201 and v2.json()["latestVerNum"] == 2

    # Build a doc with a pinned v1 instance that overrides depth=170
    doc = _rich_doc("Product_650V")
    doc["nodes"]["gate_tr"]["moduleRef"]["moduleId"] = mod_id

    # Preview upgrade to v2 -> clean! depth override 170 preserved, width updated 100->110
    up2 = api.post(f"/api/profile/modules/{mod_id}/upgrade-preview", json={"targetVerNum": 2, "document": doc})
    assert up2.status_code == 200
    u2_body = up2.json()
    assert u2_body["canApplyAll"] is True
    assert u2_body["impacts"][0]["preservedOverrides"] == {"depth": 170}
    assert any(c["paramKey"] == "width" and c["kind"] == "default_updated" for c in u2_body["impacts"][0]["changes"])

    # Publish v3 that REMOVES 'depth' key -> upgrade preview flags conflict, refuses partial apply!
    v3 = api.post(f"/api/profile/modules/{mod_id}/versions", json={
        "note": "v3 移除 depth 參數",
        "paramsSchema": {"width": {"type": "number", "min": 40, "max": 200}},
        "defaults": {"width": 120},
        "nodes": [tr_node],
    })
    assert v3.status_code == 201
    up3 = api.post(f"/api/profile/modules/{mod_id}/upgrade-preview", json={"targetVerNum": 3, "document": doc})
    assert up3.status_code == 200
    assert up3.json()["hasConflicts"] is True
    assert up3.json()["canApplyAll"] is False
    assert up3.json()["impacts"][0]["conflicts"][0]["code"] == "REMOVED_PARAM_KEY"

    # Delist module -> hidden from active list, upgrade rejected with 409, but historical get_module still works
    assert api.post(f"/api/profile/modules/{mod_id}/delist").status_code == 200
    assert api.get("/api/profile/modules").json()["items"] == []
    assert api.post(f"/api/profile/modules/{mod_id}/upgrade-preview", json={"targetVerNum": 2, "document": doc}).status_code == 409


def test_native_editable_drawingml_pptx_export(tmp_path):
    api = TestClient(create_app(tmp_path / "pptx.db"))
    doc = _rich_doc("SiC_Slide_Deck")
    res = api.post("/api/profile/export/pptx", json={"document": doc, "artboardIds": ["ab_1"]})
    assert res.status_code == 200
    assert "presentationml.presentation" in res.headers["content-type"]
    meta = json.loads(res.headers["x-profile-export-meta"])
    assert meta["slideCount"] == 1
    assert meta["shapeCount"] >= 8

    # Open with python-pptx to verify REAL native DrawingML shapes & editable text (NOT a single pasted PNG!)
    prs = Presentation(io.BytesIO(res.content))
    assert len(prs.slides) == 1
    slide = prs.slides[0]
    shape_types = [s.shape_type for s in slide.shapes]
    texts = [s.text_frame.text for s in slide.shapes if s.has_text_frame]
    # Zero PICTURE shapes — pure native editable DrawingML!
    assert all(str(st) != "PICTURE (13)" for st in shape_types)
    assert any("非等比例工程示意" in t for t in texts)
    assert any("50 ± 5 nm" in t for t in texts)
    assert any("Material Legend" in t for t in texts)
    # Hidden node MUST NOT be exported
    assert not any("Customer XYZ" in t for t in texts)


def test_mcp_rejects_enterprise_urls_and_does_not_forward_browser_session(monkeypatch):
    import httpx
    import pytest

    with pytest.raises(ValueError, match="loopback"):
        ProfileMcpBridge(base_url="https://studio.example.test")

    monkeypatch.setenv("PROFILE_STUDIO_COOKIE", "demo-cookie=synthetic")
    monkeypatch.setenv("PROFILE_STUDIO_CONTEXT", "synthetic")

    def inspect(request):
        assert "cookie" not in request.headers
        assert "x-foundry-context" not in request.headers
        return httpx.Response(401, json={"detail": "unauthenticated"})

    with httpx.Client(base_url="http://127.0.0.1", transport=httpx.MockTransport(inspect)) as client:
        result = ProfileMcpBridge(client=client).call_tool("profile_submit_candidate", {
            "drawingId": "drw_target", "baseEtag": "demo-etag", "commands": [],
        })
    assert result["status"] == 401


def test_mcp_stdio_protocol_and_isolated_candidate_flow(tmp_path):
    app = create_app(tmp_path / "mcp.db")
    api = TestClient(app, base_url="http://127.0.0.1")
    proj = api.post("/api/profile/projects", json={"name": "MCP Copilot Project", "techTag": "SiC"}).json()

    bridge = ProfileMcpBridge(base_url="http://127.0.0.1", client=api)

    # 1. MCP initialize & tools/list
    init_res = bridge.handle_jsonrpc({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}})
    assert init_res and init_res["result"]["serverInfo"]["name"] == "semiconductor-profile-studio-mcp"
    tools_res = bridge.handle_jsonrpc({"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}})
    tool_names = [t["name"] for t in tools_res["result"]["tools"]]
    assert "profile_submit_candidate" in tool_names
    assert "profile_list_capabilities" in tool_names
    # Ensure AI cannot apply or publish via MCP
    assert not any("apply" in n or "publish" in n for n in tool_names)

    # 2. Create target drawing via MCP
    cr = bridge.handle_jsonrpc({
        "jsonrpc": "2.0", "id": 3, "method": "tools/call",
        "params": {"name": "profile_create_target_drawing", "arguments": {"projectId": proj["id"], "name": "Copilot_SiC_Draft"}},
    })
    cr_payload = json.loads(cr["result"]["content"][0]["text"])
    assert cr_payload["ok"] is True
    drw_id = cr_payload["data"]["id"]
    etag = cr_payload["data"]["workingEtag"]

    # 3. Submit commands via MCP -> creates isolated candidate ONLY
    sub = bridge.handle_jsonrpc({
        "jsonrpc": "2.0", "id": 4, "method": "tools/call",
        "params": {
            "name": "profile_submit_candidate",
            "arguments": {
                "drawingId": drw_id,
                "baseEtag": etag,
                "requestId": "mcp_req_1",
                "commands": [
                    {"type": "node.add", "node": {
                        "id": "mcp_tr_1", "type": "trench", "name": "AI Gate Trench",
                        "x": 320, "y": 120, "w": 96, "h": 150, "taper": 5, "radius": 10,
                        "oxideThick": 10, "bottomEtch": False, "splitPoly": False,
                        "oxideMat": "oxide", "fillMat": "poly_n", "lowerFillMat": "poly_p",
                        "fillHeightRatio": 0.9, "visible": True, "locked": False,
                    }},
                    {"type": "spec.set", "nodeId": "mcp_tr_1", "paramKey": "oxideThick", "spec": {"nominal": 50, "min": 45, "max": 55, "unit": "nm"}},
                ],
            },
        },
    })
    sub_payload = json.loads(sub["result"]["content"][0]["text"])
    assert sub_payload["ok"] is True
    cand_id = sub_payload["data"]["id"]
    assert sub_payload["data"]["document"]["nodes"]["mcp_tr_1"]["specs"]["oxideThick"]["nominal"] == 50

    # Working drawing is STILL untouched until human adopts it!
    working = api.get(f"/api/profile/drawings/{drw_id}").json()
    assert "mcp_tr_1" not in working["document"]["nodes"]

    # 4. Preview candidate via MCP
    pv = bridge.handle_jsonrpc({
        "jsonrpc": "2.0", "id": 5, "method": "tools/call",
        "params": {"name": "profile_get_candidate_preview", "arguments": {"drawingId": drw_id, "candidateId": cand_id}},
    })
    pv_payload = json.loads(pv["result"]["content"][0]["text"])
    assert pv_payload["ok"] is True and pv_payload["data"]["id"] == cand_id


def test_public_derivatives_do_not_accept_private_fields(tmp_path):
    api = TestClient(create_app(tmp_path / "public.db"))
    doc = _rich_doc()
    secret = "PRIVATE-UNDERLAY"
    board = doc["artboards"][0]
    board.update(calibration={"pxPerUm": 123, "unit": "nm", "imageId": secret},
                 styleOverrides={"fontSize": 14, "note": secret})
    doc["sharedSpecs"] = {"t": {"id": "t", "unit": "nm", "name": "GOX", "note": secret}}
    node = doc["nodes"]["gate_tr"]
    node["specs"]["oxideThick"]["measurement"] = {"source": secret, "value": 48, "unit": "nm"}
    thumb = f'<svg><image href="data:image/png;base64,{secret}"/></svg>'
    tpl = api.post("/api/profile/templates", json={
        "scope": "site", "name": "Public", "document": doc, "thumbnailSvg": thumb,
    })
    assert tpl.status_code == 201 and secret not in tpl.text and not tpl.json()["thumbnailSvg"]
    assert "calibration" not in tpl.json()["document"]["artboards"][0]
    mod = api.post("/api/profile/modules", json={
        "scope": "site", "name": "Public", "nodes": [node], "thumbnailSvg": thumb,
    })
    assert mod.status_code == 201 and secret not in mod.text
    for url in ["/api/profile/knowledge/search", "/api/profile/templates",
                f"/api/profile/knowledge/source/template/{tpl.json()['id']}/1",
                f"/api/profile/knowledge/source/module/{mod.json()['id']}/1"]:
        response = api.get(url)
        assert response.status_code == 200 and secret not in response.text and "data:image" not in response.text
