"""Tests for Phase 4 Wave 2: Headless CLI comparison parity & native editable Comparison PPTX publishing."""
from __future__ import annotations

import io
from pptx import Presentation

from app.profile.core_runner import HeadlessCoreRunner
from app.profile.pptx_comparison import build_comparison_pptx


def _make_comparison_pair():
    base_doc = {
        "schemaVersion": "1.0.0",
        "id": "doc_cmp_base",
        "name": "SiC_Plan_A",
        "updatedAt": "2027-01-02T00:00:00.000Z",
        "pubStyle": "corporate",
        "activeArtboardId": "ab_1",
        "artboards": [
            {
                "id": "ab_1",
                "name": "A-A'",
                "width": 840,
                "height": 520,
                "scaleMode": "calibrated",
                "calibration": {"pxPerUm": 100, "unit": "um"},
                "referenceImage": {"dataUrl": "data:image/png;base64,SECRET_REF", "visible": True, "opacity": 0.5, "x": 0, "y": 0, "w": 840, "h": 520, "locked": True},
                "nodeIds": ["ly_ox", "tr_main", "ly_hidden", "ly_cand"],
            }
        ],
        "nodes": {
            "ly_ox": {
                "id": "ly_ox", "type": "layer", "name": "Gate Oxide", "x": 60, "y": 240, "w": 520, "h": 40,
                "mat": "oxide", "label": "Gate Oxide", "thin": False, "visible": True, "locked": False,
                "specs": {"thickness": {"designValue": 200, "nominal": 200, "min": 160, "max": 220, "unit": "nm", "location": "gate_center"}},
            },
            "tr_main": {
                "id": "tr_main", "type": "trench", "name": "Main Trench", "x": 260, "y": 140, "w": 80, "h": 150,
                "taper": 6, "radius": 4, "oxideThick": 5, "bottomEtch": False, "splitPoly": False,
                "oxideMat": "oxide", "fillMat": "poly", "lowerFillMat": "poly", "fillHeightRatio": 1,
                "visible": True, "locked": False,
                "specs": {"depth": {"designValue": 1.5, "nominal": 1.5, "min": 1.3, "max": 1.7, "unit": "um", "location": "center"}},
            },
            "ly_hidden": {
                "id": "ly_hidden", "type": "layer", "name": "SECRET_HIDDEN_LAYER", "x": 60, "y": 300, "w": 520, "h": 20,
                "mat": "metal", "label": "SECRET_HIDDEN", "thin": False, "visible": False, "locked": False,
            },
            "ly_cand": {
                "id": "ly_cand", "type": "layer", "name": "UNADOPTED_CANDIDATE", "x": 60, "y": 340, "w": 520, "h": 20,
                "mat": "nitride", "label": "UNADOPTED", "thin": False, "visible": True, "locked": False,
                "provenance": {"source": "ai_candidate"},
            },
        },
        "bindings": [],
        "components": [],
        "designChecks": [
            {
                "id": "chk_ox", "name": "Gate Oxide Min", "scope": "single_doc", "exprKind": "single_value",
                "terms": [{"ref": {"nodeId": "ly_ox", "paramKey": "thickness", "location": "gate_center"}, "sign": 1}],
                "min": 180, "unit": "nm",
            }
        ],
        "provenance": {"source": "user_specified"},
    }

    cmp_doc = {
        **base_doc,
        "id": "doc_cmp_exp",
        "name": "SiC_Plan_B",
        "nodes": {
            **base_doc["nodes"],
            "ly_ox": {
                **base_doc["nodes"]["ly_ox"],
                "specs": {"thickness": {"designValue": 170, "nominal": 200, "min": 160, "max": 220, "unit": "nm", "location": "gate_center"}},
            },
            "tr_main": {
                **base_doc["nodes"]["tr_main"],
                "h": 185,
                "specs": {"depth": {"designValue": 1.85, "nominal": 1.5, "min": 1.3, "max": 1.7, "unit": "um", "location": "center"}},
            },
        },
    }
    return base_doc, cmp_doc


def test_headless_cli_compare_and_editable_comparison_pptx():
    base_doc, cmp_doc = _make_comparison_pair()
    runner = HeadlessCoreRunner()
    res, _elapsed = runner.invoke({
        "action": "compare",
        "document": base_doc,
        "compareDocument": cmp_doc,
    })
    assert res["ok"] is True
    report = res["comparison"]
    assert report["ngSummary"]["newNg"] == 1
    tr_diff = next(e for e in report["engineeringDiffs"] if e["nodeId"] == "tr_main")
    assert tr_diff["deltaDisplay"] == "+0.35 μm"
    assert tr_diff["percentDisplay"] == "+23.33%"

    pptx_bytes, filename, meta = build_comparison_pptx({
        "docName": "SiC_Compare_Review",
        "pubStyle": "corporate",
        "artboardWidth": 840,
        "artboardHeight": 520,
        "calibrated": True,
        "report": report,
    })
    assert filename == "SiC_Compare_Review_comparison.pptx"
    assert meta["slideCount"] == 2
    assert meta["editableDrawingML"] is True
    assert meta["referenceImageStripped"] is True

    # Open with python-pptx and verify native editable shapes, table, and NO private/hidden/candidate leaks!
    prs = Presentation(io.BytesIO(pptx_bytes))
    assert len(prs.slides) == 2

    all_text = []
    picture_count = 0
    table_count = 0
    for slide in prs.slides:
        for shp in slide.shapes:
            if shp.shape_type == 13:  # PICTURE — must be 0 (never downgraded to screenshot!)
                picture_count += 1
            if shp.has_table:
                table_count += 1
                for row in shp.table.rows:
                    for cell in row.cells:
                        all_text.append(cell.text)
            if shp.has_text_frame:
                all_text.append(shp.text_frame.text)

    joined = "\n".join(all_text)
    assert picture_count == 0
    assert table_count == 1
    assert "+0.35 μm" in joined
    assert "+23.33%" in joined
    assert "新增 NG" in joined
    assert "SECRET_REF" not in joined
    assert "SECRET_HIDDEN" not in joined
    assert "UNADOPTED_CANDIDATE" not in joined
