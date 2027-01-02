"""Backend tests for Phase 3 Wave 2b: Headless CLI parity, PPTX dimension layers, and sanitizer."""
from __future__ import annotations

import io
from pptx import Presentation

from app.profile.core_runner import HeadlessCoreRunner
from app.profile.pptx_exporter import export_document_to_pptx
from app.profile.sanitizer import sanitize_for_public_publish


def _sample_doc_with_dim_layers() -> dict:
    return {
        "schemaVersion": "1.0.0",
        "id": "doc_dim_layers",
        "name": "Wave2b_Dim_Layers",
        "updatedAt": "2027-01-02T00:00:00.000Z",
        "pubStyle": "corporate",
        "activeArtboardId": "ab_1",
        "dimensionGroups": [
            {"id": "dg_trench", "name": "Trench Geometry", "visible": True, "color": "#2563eb"},
            {"id": "dg_oxide", "name": "Oxide Thickness", "visible": False, "color": "#0d9488"},
        ],
        "artboards": [
            {
                "id": "ab_1",
                "name": "Baseline",
                "subtitle": "SiC Double Trench",
                "width": 840,
                "height": 520,
                "scaleMode": "engineering_schematic",
                "referenceImage": {
                    "dataUrl": "data:image/png;base64,AAAA",
                    "x": 0, "y": 0, "w": 840, "h": 520,
                    "opacity": 0.5, "rotation": 0, "locked": False, "visible": True,
                },
                "nodeIds": ["ly1", "tr1", "dm_vis", "dm_hid"],
            },
        ],
        "nodes": {
            "ly1": {
                "id": "ly1", "type": "layer", "name": "N- Drift", "x": 60, "y": 140, "w": 720, "h": 260,
                "mat": "n_drift", "label": "N- Drift", "thin": False, "visible": True, "locked": False,
                "specs": {"thickness": {"nominal": 10, "unit": "um"}},
            },
            "tr1": {
                "id": "tr1", "type": "trench", "name": "Gate Trench", "x": 280, "y": 140, "w": 110, "h": 180,
                "taper": 6, "radius": 12, "oxideThick": 12, "bottomEtch": False, "splitPoly": False,
                "oxideMat": "oxide", "fillMat": "poly_n", "lowerFillMat": "poly_p", "fillHeightRatio": 0.9,
                "visible": True, "locked": False,
                "specs": {
                    "depth": {"nominal": 1.4, "min": 1.3, "max": 1.5, "unit": "um"},
                    "oxideThick": {
                        "nominal": 50, "min": 45, "max": 55, "unit": "nm",
                        "measurements": [
                            {"id": "m1", "value": 57, "unit": "nm", "source": "TEM #1", "location": "Corner"},
                        ],
                    },
                },
            },
            "dm_vis": {
                "id": "dm_vis", "type": "dimension", "name": "D1 Depth",
                "x1": 410, "y1": 140, "x2": 410, "y2": 320,
                "labelX": 495, "labelY": 210, "manualLabelPos": True,
                "label": "[D1] Depth: 1.4 ± 0.1 μm",
                "dimNumber": "D1", "dimGroupId": "dg_trench",
                "targetNodeId": "tr1", "targetParam": "depth",
                "visible": True, "locked": False,
            },
            "dm_hid": {
                "id": "dm_hid", "type": "dimension", "name": "D2 GOX",
                "x1": 280, "y1": 220, "x2": 292, "y2": 220,
                "label": "[D2] GOX: 50 ± 5 nm",
                "dimNumber": "D2", "dimGroupId": "dg_oxide",
                "targetNodeId": "tr1", "targetParam": "oxideThick",
                "visible": True, "locked": False,
            },
        },
        "bindings": [],
        "components": [],
        "provenance": {"source": "user_specified"},
    }


def test_pptx_respects_hidden_dimension_groups_and_offset_labels():
    doc = _sample_doc_with_dim_layers()
    for style in ("corporate", "ieee", "cad", "monochrome"):
        doc["pubStyle"] = style
        raw, meta = export_document_to_pptx(doc)
        assert meta["slideCount"] == 1
        prs = Presentation(io.BytesIO(raw))
        slide = prs.slides[0]
        texts = [sh.text for sh in slide.shapes if sh.has_text_frame]
        names = [sh.name for sh in slide.shapes]
        assert any("[D1] Depth: 1.4 ± 0.1 μm" in t for t in texts)
        assert not any("[D2] GOX" in t for t in texts)
        assert any("Dim Leader: D1 Depth" in n for n in names)
        assert not any("Reference" in n for n in names)


def test_sanitizer_strips_hidden_dim_groups_and_private_measurements():
    res = sanitize_for_public_publish(_sample_doc_with_dim_layers())
    san = res["sanitizedDocument"]
    assert "dm_vis" in san["nodes"]
    assert "dm_hid" not in san["nodes"]
    assert len(san.get("dimensionGroups", [])) == 1
    assert san["dimensionGroups"][0]["id"] == "dg_trench"
    # Private measurements must not leak into public templates
    assert "measurements" not in san["nodes"]["tr1"]["specs"]["oxideThick"]


def test_headless_cli_supports_auto_dim_and_group_commands():
    doc = _sample_doc_with_dim_layers()
    runner = HeadlessCoreRunner()
    # Test AI auto_generate via Headless Node CLI
    res, _ = runner.invoke({
        "action": "dispatch",
        "document": doc,
        "provenance": "ai_candidate",
        "commands": [
            {"type": "dim.auto_generate", "targetIds": ["tr1"]},
        ],
    })
    assert res["ok"] is True
    assert res["summary"]["createdCount"] >= 2

    # Test user passive measurement via Headless Node CLI
    res2, _ = runner.invoke({
        "action": "dispatch",
        "document": doc,
        "provenance": "user_specified",
        "commands": [
            {
                "type": "spec.add_measurement",
                "nodeId": "tr1",
                "paramKey": "oxideThick",
                "measurement": {"value": 48, "unit": "nm", "source": "TEM #2", "location": "Left Wall"},
            },
        ],
    })
    assert res2["ok"] is True
    spec = res2["document"]["nodes"]["tr1"]["specs"]["oxideThick"]
    assert spec["nominal"] == 50  # design spec untouched
    assert len(spec["measurements"]) == 2
