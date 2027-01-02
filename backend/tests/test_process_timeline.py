"""Tests for Phase 4 Wave 1: 356-step CSV/XLSX import, public sanitizer isolation, Headless checks & MCP flow context."""
from __future__ import annotations

import base64
from pathlib import Path

import pytest

from app.profile.core_runner import HeadlessCoreRunner
from app.profile.flow_table_import import parse_flow_table_bytes
from app.profile.sanitizer import sanitize_for_public_publish

EXAMPLES_DIR = Path(__file__).resolve().parents[2] / "docs" / "product" / "examples"


def test_parse_356_step_csv_and_xlsx_preserves_leading_zeros_and_rejects_formulas():
    csv_path = EXAMPLES_DIR / "fab-356-steps.csv"
    xlsx_path = EXAMPLES_DIR / "fab-356-steps.xlsx"
    assert csv_path.exists() and xlsx_path.exists()

    parsed_csv = parse_flow_table_bytes(csv_path.read_bytes(), csv_path.name)
    assert parsed_csv["summary"]["totalParsed"] == 356
    assert parsed_csv["rows"][0]["stepCode"] == "0010"  # Leading zero preserved!
    assert parsed_csv["summary"]["duplicateNameCount"] > 0

    parsed_xlsx = parse_flow_table_bytes(xlsx_path.read_bytes(), xlsx_path.name, sheet="Flow_All_356")
    assert parsed_xlsx["summary"]["totalParsed"] == 356
    assert set(parsed_xlsx["availableSheets"]) == {"Flow_All_356", "FEOL_Flow", "BEOL_Flow"}
    assert parsed_xlsx["rows"][0]["stepCode"] == "0010"

    # Formula rejection (never execute external formulas!)
    formula_csv = b"StepCode,StepName,Value,Unit\n0010,Init,=SUM(A1:A2),nm\n0020,Valid,50,nm\n"
    parsed_bad = parse_flow_table_bytes(formula_csv, "formula.csv")
    assert parsed_bad["summary"]["totalParsed"] == 1
    assert parsed_bad["summary"]["issueCount"] == 1
    assert "公式" in parsed_bad["issues"][0]["reason"]


def test_public_sanitizer_strips_private_process_flow_and_design_checks():
    doc = {
        "schemaVersion": "1.0.0",
        "id": "doc_priv_flow",
        "name": "Internal_Flow_Example",
        "pubStyle": "corporate",
        "activeArtboardId": "ab_1",
        "artboards": [{"id": "ab_1", "name": "A-A'", "width": 800, "height": 500, "scaleMode": "schematic", "nodeIds": ["n1"]}],
        "nodes": {
            "n1": {
                "id": "n1", "type": "layer", "name": "Base Oxide", "x": 40, "y": 200, "w": 500, "h": 40,
                "mat": "oxide", "label": "Oxide", "thin": False, "visible": True, "locked": False,
                "specs": {
                    "thickness": {
                        "nominal": 200, "min": 160, "max": 220, "designValue": 170, "unit": "nm",
                        "measurements": [{"id": "m1", "value": 172, "unit": "nm", "source": "Internal TEM"}],
                    }
                },
            }
        },
        "bindings": [],
        "components": [],
        "processFlow": {
            "id": "flow_1", "name": "Secret Fab Flow", "sections": [], "activeSectionId": "s1",
            "variants": [], "activeVariantId": "v1", "activeStepId": "stp1", "viewPhase": "after",
            "steps": [{"id": "stp1", "stepCode": "0010", "name": "Secret Step", "order": 1, "sections": {}}],
        },
        "designChecks": [
            {"id": "c1", "name": "Internal Check", "scope": "single_doc", "exprKind": "single_value", "terms": [], "min": 160, "unit": "nm"}
        ],
        "provenance": {"source": "user_specified"},
    }
    res = sanitize_for_public_publish(doc)
    sanitized = res["sanitizedDocument"]
    assert "processFlow" not in sanitized
    assert "designChecks" not in sanitized
    assert "measurements" not in sanitized["nodes"]["n1"]["specs"]["thickness"]
    assert any("製程站表" in item for item in res["removedItems"])
    assert any("設計規格檢查" in item for item in res["removedItems"])


def test_headless_cli_evaluates_cross_layer_200_to_170_ng():
    doc = {
        "schemaVersion": "1.0.0",
        "id": "doc_hl_chk",
        "name": "HL_Cross_Layer",
        "updatedAt": "2027-01-02T00:00:00.000Z",
        "pubStyle": "corporate",
        "activeArtboardId": "ab_1",
        "artboards": [{"id": "ab_1", "name": "A-A'", "width": 800, "height": 500, "scaleMode": "schematic", "nodeIds": ["ly1"]}],
        "nodes": {
            "ly1": {
                "id": "ly1", "type": "layer", "name": "S010 Oxide", "x": 40, "y": 200, "w": 500, "h": 40,
                "mat": "oxide", "label": "Oxide", "thin": False, "visible": True, "locked": False,
                "specs": {"thickness": {"nominal": 200, "min": 160, "max": 220, "designValue": 170, "unit": "nm", "location": "gate_center"}},
            }
        },
        "bindings": [],
        "components": [],
        "designChecks": [
            {
                "id": "chk_rem",
                "name": "S030 Remaining Thickness",
                "scope": "single_doc",
                "exprKind": "difference",
                "terms": [
                    {"ref": {"nodeId": "ly1", "paramKey": "thickness", "location": "gate_center"}, "sign": 1},
                    {"ref": {"constantOffset": {"value": 120, "unit": "nm", "label": "Etch"}}, "sign": -1},
                ],
                "min": 60,
                "unit": "nm",
            }
        ],
        "provenance": {"source": "user_specified"},
    }
    res, _elapsed = HeadlessCoreRunner().invoke({"action": "evaluate_checks", "document": doc})
    assert res["ok"] is True
    assert res["designChecks"]["ngCount"] == 1
    assert res["designChecks"]["results"][0]["actualValue"] == 50
    assert res["designChecks"]["results"][0]["violationAmount"] == 10
