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


def test_parse_same_step_code_distinct_names_produces_distinct_order_independent_keys():
    # Architect Defect 1: 010 Etch and 010 Clean without formal UID must NOT share the same sourceKey!
    csv_a = b"StepCode,StepName,Value,Unit\n010,Etch,100,nm\n010,Clean,50,nm\n"
    csv_b = b"StepCode,StepName,Value,Unit\n010,Clean,50,nm\n010,Etch,100,nm\n"
    pa = parse_flow_table_bytes(csv_a, "a.csv")
    pb = parse_flow_table_bytes(csv_b, "b.csv")
    ka = {r["name"]: r["sourceKey"] for r in pa["rows"]}
    kb = {r["name"]: r["sourceKey"] for r in pb["rows"]}
    assert ka["Etch"] != ka["Clean"]
    assert ka["Etch"] == kb["Etch"]
    assert ka["Clean"] == kb["Clean"]

    # Duplicate (010, Clean) without UID must NOT fabricate order-dependent keys
    csv_dup = b"StepCode,StepName,Value,Unit\n010,Clean,50,nm\n010,Clean,60,nm\n"
    pd = parse_flow_table_bytes(csv_dup, "dup.csv")
    assert pd["rows"][0]["sourceKey"] is None
    assert pd["rows"][1]["sourceKey"] is None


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


def test_headless_cli_regression_for_four_confirmed_defects():
    runner = HeadlessCoreRunner()
    base_doc = {
        "schemaVersion": "1.0.0",
        "id": "doc_repro_py",
        "name": "ReproPy",
        "updatedAt": "2027-01-02T00:00:00.000Z",
        "pubStyle": "corporate",
        "activeArtboardId": "ab_1",
        "artboards": [{"id": "ab_1", "name": "Main", "width": 840, "height": 520, "scaleMode": "schematic", "nodeIds": ["ly_1"]}],
        "nodes": {
            "ly_1": {
                "id": "ly_1", "type": "layer", "name": "Oxide", "x": 100, "y": 100, "w": 400, "h": 40,
                "mat": "oxide", "visible": True, "locked": False,
                "specs": {"thickness": {"designValue": 50, "unit": "nm"}},
            }
        },
        "bindings": [],
        "components": [],
        "provenance": {"source": "user_specified"},
    }

    # 1. Reimport without policy refuses to silently drop S010; with keep policy preserves S010
    r_init, _ = runner.invoke({
        "action": "dispatch", "document": base_doc, "provenance": "user_specified",
        "commands": [{"type": "flow.init", "name": "F", "seedFromCurrentArtboard": True, "initialStepCode": "S010", "initialStepName": "Init"}],
    })
    assert r_init["ok"] is True
    r_block, _ = runner.invoke({
        "action": "dispatch", "document": r_init["document"], "provenance": "user_specified",
        "commands": [{"type": "flow.import_steps", "rows": [{"stepCode": "S020", "name": "Etch"}]}],
    })
    assert r_block["ok"] is False
    r_keep, _ = runner.invoke({
        "action": "dispatch", "document": r_init["document"], "provenance": "user_specified",
        "commands": [{"type": "flow.import_steps", "rows": [{"stepCode": "S020", "name": "Etch"}], "unmatchedPolicy": "keep"}],
    })
    assert r_keep["ok"] is True
    codes = [s["stepCode"] for s in r_keep["document"]["processFlow"]["steps"]]
    assert "S010" in codes and "S020" in codes

    # 2. step_before with ref.stepId reads 50 nm (NG), NOT 100 nm (PASS)
    sec_id = r_init["document"]["processFlow"]["activeSectionId"]
    r_before, _ = runner.invoke({
        "action": "dispatch", "document": r_init["document"], "provenance": "user_specified",
        "commands": [
            {
                "type": "flow.step_add", "id": "stp_020", "stepCode": "S020", "name": "Dep", "mode": "delta_commands",
                "commands": [{"type": "spec.set", "nodeId": "ly_1", "paramKey": "thickness", "spec": {"designValue": 100, "unit": "nm"}}],
            },
            {
                "type": "design_check.upsert",
                "rule": {
                    "id": "chk_before", "name": "Before S020", "scope": "step_before", "stepId": "stp_020", "sectionId": sec_id,
                    "exprKind": "single_value",
                    "terms": [{"ref": {"stepId": "stp_020", "sectionId": sec_id, "nodeId": "ly_1", "paramKey": "thickness"}, "sign": 1}],
                    "min": 60, "unit": "nm",
                },
            },
        ],
    })
    assert r_before["ok"] is True
    chk_before = next(r for r in r_before["designChecks"]["results"] if r["ruleId"] == "chk_before")
    assert chk_before["status"] == "ng"
    assert chk_before["actualValue"] == 50

    # 3. Incomplete flow Final MUST NOT PASS (returns needs_review)
    r_inc, _ = runner.invoke({
        "action": "dispatch", "document": r_before["document"], "provenance": "user_specified",
        "commands": [
            {"type": "flow.step_add", "id": "stp_030", "stepCode": "S030", "name": "Pending", "mode": "pending"},
            {
                "type": "design_check.upsert",
                "rule": {
                    "id": "chk_final", "name": "Final", "scope": "final", "sectionId": sec_id, "exprKind": "single_value",
                    "terms": [{"ref": {"sectionId": sec_id, "nodeId": "ly_1", "paramKey": "thickness"}, "sign": 1}],
                    "min": 60, "unit": "nm",
                },
            },
        ],
    })
    assert r_inc["ok"] is True
    chk_final = next(r for r in r_inc["designChecks"]["results"] if r["ruleId"] == "chk_final")
    assert chk_final["status"] == "needs_review"

    # 4. Incomplete difference formula rejected at upsert AND returns insufficient_data on raw evaluate_checks
    r_bad_diff, _ = runner.invoke({
        "action": "dispatch", "document": r_before["document"], "provenance": "user_specified",
        "commands": [{
            "type": "design_check.upsert",
            "rule": {
                "id": "chk_bad", "name": "Bad Diff", "scope": "step_after", "stepId": "stp_020", "sectionId": sec_id,
                "exprKind": "difference",
                "terms": [{"ref": {"stepId": "stp_020", "sectionId": sec_id, "nodeId": "ly_1", "paramKey": "thickness"}, "sign": 1}],
                "min": 60, "unit": "nm",
            },
        }],
    })
    assert r_bad_diff["ok"] is False

    raw_doc = dict(r_before["document"])
    raw_doc["designChecks"] = [{
        "id": "chk_raw_bad", "name": "Raw Bad Diff", "scope": "step_after", "stepId": "stp_020", "sectionId": sec_id,
        "exprKind": "difference",
        "terms": [{"ref": {"stepId": "stp_020", "sectionId": sec_id, "nodeId": "ly_1", "paramKey": "thickness"}, "sign": 1}],
        "min": 60, "unit": "nm",
    }]
    r_raw, _ = runner.invoke({"action": "evaluate_checks", "document": raw_doc})
    assert r_raw["ok"] is True
    assert r_raw["designChecks"]["results"][0]["status"] == "insufficient_data"


def test_headless_cli_architect_defects_mixed_batch_and_missing_timeline():
    runner = HeadlessCoreRunner()
    base_doc = {
        "schemaVersion": "1.0.0",
        "id": "doc_hl_arch",
        "name": "HL_Arch",
        "updatedAt": "2027-01-02T00:00:00.000Z",
        "pubStyle": "corporate",
        "activeArtboardId": "ab_1",
        "artboards": [{"id": "ab_1", "name": "A-A'", "width": 840, "height": 520, "scaleMode": "calibrated", "calibration": {"pxPerUm": 100, "unit": "um"}, "nodeIds": ["ly_n"]}],
        "nodes": {
            "ly_n": {
                "id": "ly_n", "type": "layer", "name": "N", "x": 40, "y": 200, "w": 500, "h": 40,
                "mat": "oxide", "label": "N", "thin": False, "visible": True, "locked": False,
                "specs": {"thickness": {"designValue": 200, "nominal": 200, "min": 150, "max": 250, "unit": "nm"}},
            }
        },
        "bindings": [],
        "components": [],
        "designChecks": [
            {
                "id": "chk_no_flow_final", "name": "Final Without Flow", "scope": "final", "exprKind": "single_value",
                "terms": [{"ref": {"nodeId": "ly_n", "paramKey": "thickness"}, "sign": 1}],
                "min": 150, "max": 250, "unit": "nm",
            },
            {
                "id": "chk_single_ok", "name": "Single Doc OK", "scope": "single_doc", "exprKind": "single_value",
                "terms": [{"ref": {"nodeId": "ly_n", "paramKey": "thickness"}, "sign": 1}],
                "min": 150, "max": 250, "unit": "nm",
            },
        ],
        "provenance": {"source": "user_specified"},
    }

    # Defect 4: Without processFlow, final rule must NOT pass (insufficient_data), while single_doc passes
    r_no_flow, _ = runner.invoke({"action": "evaluate_checks", "document": base_doc})
    assert r_no_flow["ok"] is True
    by_id = {r["ruleId"]: r for r in r_no_flow["designChecks"]["results"]}
    assert by_id["chk_no_flow_final"]["status"] == "insufficient_data"
    assert by_id["chk_single_ok"]["status"] == "pass"

    # Defect 3: Mixed batch [node.update(N -> NEW), flow.set_active(final)] persists NEW across re-projection!
    r_init, _ = runner.invoke({
        "action": "dispatch", "document": base_doc, "provenance": "user_specified",
        "commands": [{"type": "flow.init", "name": "F", "seedFromCurrentArtboard": True, "initialStepCode": "S010", "initialStepName": "Init"}],
    })
    assert r_init["ok"] is True
    r_mixed, _ = runner.invoke({
        "action": "dispatch", "document": r_init["document"], "provenance": "user_specified",
        "commands": [
            {"type": "node.update", "id": "ly_n", "patch": {"name": "NEW", "label": "NEW"}},
            {"type": "flow.set_active", "stepId": "final"},
        ],
    })
    assert r_mixed["ok"] is True
    assert r_mixed["document"]["processFlow"]["activeStepId"] == "final"
    assert r_mixed["document"]["nodes"]["ly_n"]["name"] == "NEW"
    # Re-project via evaluate_checks -> still NEW!
    r_reproj, _ = runner.invoke({"action": "evaluate_checks", "document": r_mixed["document"]})
    assert r_reproj["ok"] is True
    assert r_mixed["document"]["processFlow"]["steps"][0]["sections"][r_mixed["document"]["processFlow"]["activeSectionId"]]["checkpoint"]["nodes"]["ly_n"]["name"] == "NEW"
