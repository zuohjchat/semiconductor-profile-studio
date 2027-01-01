import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.profile.flow_import import parse_flow
from app.profile.mcp_server import ProfileMcpBridge

CASE = Path(__file__).resolve().parents[2] / "docs/product/examples/sic-flow.csv"


def test_import_transpose_and_reject_formula(tmp_path):
    csv = parse_flow(CASE)
    xlsx = parse_flow(CASE.with_suffix(".xlsx"))
    assert xlsx.model_dump(exclude_none=True) == json.loads(CASE.with_suffix(".json").read_text("utf8"))["flow"]
    assert [r.model_dump(exclude={"sheet", "cells"}) for r in csv.rows] == [
        r.model_dump(exclude={"sheet", "cells"}) for r in xlsx.rows]
    assert (csv.rows[2].station, csv.rows[2].cells, xlsx.rows[2].cells) == ("030", "A4:E4", "D1:D5")
    assert xlsx.rows[3].text == "GOX 50 nm"
    bad = tmp_path / "bad.csv"
    for value in ("=2+8", "nan", "0", "-1", ""):
        bad.write_text(CASE.read_text("utf8").replace(",10,", f",{value},"), encoding="utf8")
        with pytest.raises(ValueError):
            parse_flow(bad)


def test_mcp_flow_candidate_and_pin_revocation(tmp_path):
    with TestClient(create_app(tmp_path / "flow.db"), base_url="http://127.0.0.1") as api:
        bridge = ProfileMcpBridge("http://127.0.0.1", api)
        project = api.post("/api/profile/projects", json={"name": "Flow"}).json()
        target = bridge.call_tool("profile_create_target_drawing", {"name": "SiC", "projectId": project["id"]})["data"]
        flow = parse_flow(CASE).model_dump(exclude_none=True)
        base = {"drawingId": target["id"], "baseEtag": target["workingEtag"], "flow": flow}
        first = bridge.call_tool("profile_submit_flow", base)
        assert first["ok"], first
        nodes = first["data"]["document"]["nodes"]
        assert set(nodes) == {"flow_epi", "flow_poly"}
        assert nodes["flow_epi"]["specs"]["thickness"]["nominal"] == 10
        assert "A2:E2" in nodes["flow_epi"]["provenance"]["note"]
        assert nodes["flow_poly"]["specs"]["thickness"]["nominal"] == 0.8
        flow.update(groups=["gate"])
        assert bridge.call_tool("profile_submit_flow", base)["status"] == 422
        flow.update(widthUm=0.7, openingX=290)
        draft = bridge.call_tool("profile_submit_flow", base)
        assert draft["ok"], draft
        assert set(draft["data"]["document"]["nodes"]) == {"flow_gate"}
        gate = draft["data"]["document"]["nodes"]["flow_gate"]
        assert gate["specs"]["oxideThick"]["nominal"] == 50
        assert gate["specs"]["depth"]["nominal"] == 1.5
        assert gate["specs"]["width"]["nominal"] == 0.7
        assert "Mask A" in gate["provenance"]["note"]
        module = api.post("/api/profile/modules", json={"name": "SiC reference", "nodes": [gate]}).json()
        mid = module["id"]
        assert bridge.call_tool("profile_search_cards", {"q": "SiC reference"})["data"]["count"] == 1
        specs = bridge.call_tool("profile_search_specs", {"spec": "oxideThick", "min": .045, "max": .055, "unit": "um"})
        assert specs["data"]["cards"][0]["id"] == mid
        pin = {"moduleId": mid, "version": 1}
        api.post(f"/api/profile/modules/{mid}/versions", json={"nodes": [nodes["flow_epi"]]}).raise_for_status()
        pinned = bridge.call_tool("profile_get_module_version", pin)
        assert pinned["data"]["source"]["nodes"][0]["id"] == "flow_gate"
        flow.update(groups=["reference"], pin={"id": mid, "version": 1})
        ref = bridge.call_tool("profile_submit_flow", base)
        assert ref["ok"], ref
        assert next(iter(ref["data"]["document"]["nodes"].values()))["moduleRef"]["versionNum"] == 1
        url = f"/api/profile/drawings/{target['id']}"
        assert not api.get(url).json()["document"]["nodes"]
        api.post(f"/api/profile/modules/{mid}/delist").raise_for_status()
        assert bridge.call_tool("profile_get_module_version", pin)["status"] == 404
        assert api.post(f"{url}/candidates/{ref['data']['id']}/apply", json={"expectedEtag": base["baseEtag"]}).status_code == 404
        api.post(f"{url}/candidates/{draft['data']['id']}/apply", json={"expectedEtag": base["baseEtag"]}).raise_for_status()
        assert set(api.get(url).json()["document"]["nodes"]) == {"flow_gate"}
        assert bridge.call_tool("profile_submit_flow", {**base, "flow": {**flow, "groups": ["epi"]}})["status"] == 409
