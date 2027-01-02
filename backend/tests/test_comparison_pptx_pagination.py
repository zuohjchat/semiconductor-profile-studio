"""Permanent regression tests for P1-04: complete, height-aware Comparison PPTX pagination."""
from __future__ import annotations

import io

from pptx import Presentation
from pptx.util import Inches

from app.profile.pptx_comparison import build_comparison_pptx

SLIDE_W = 13.333
SLIDE_H = 7.5


def _make_report(eng_items: list[dict], ng_items: list[dict], banner: str = "NG 7（新增 4）") -> dict:
    return {
        "baseline": {"label": "Plan A", "kind": "variant"},
        "compare": {"label": "Plan B", "kind": "variant"},
        "sectionName": "A-A'",
        "summaryText": "Plan A vs Plan B · 12 項工程差異 · NG 7",
        "finalDiff": {"summaryText": "Final: 180 → 150 nm (-30 nm)", "nodeDiffs": [],
                      "baselineSnapshot": {"nodeIds": [], "nodes": {}},
                      "compareSnapshot": {"nodeIds": [], "nodes": {}}},
        "engineeringDiffs": eng_items,
        "ngDiffs": ng_items,
        "ngSummary": {
            "banner": banner, "newNg": 4, "persistentNg": 3, "resolvedNg": 0,
            "needsReview": 2, "insufficientData": 1, "missingSpecCount": 1,
            "addedSpecCount": 0, "disabledSpecCount": 0, "unmatchedSpecCount": 0,
            "directEditCount": 2, "downstreamNgCount": 5,
        },
    }


def _eng(label: str, idx: int) -> dict:
    return {
        "id": f"eng_{idx}", "featureLabel": label,
        "baselineDisplay": "150 nm" if idx % 2 else "1.50 μm",
        "compareDisplay": "0.15 μm" if idx % 2 else "1.85 μm",
        "deltaDisplay": "0 nm" if idx % 2 else "+0.35 μm",
        "percentDisplay": "— (零基準)" if idx % 2 else "+23.33%",
        "unit": "nm", "changed": True, "reliability": "quantitative",
        "specVersionChanged": idx == 5,
        "reliabilityNote": "定量可比較" if idx != 11 else "待確認：量測資料不足",
    }


def _ng(name: str, idx: int) -> dict:
    cats = ["new_ng", "persistent_ng", "resolved_ng", "needs_review", "insufficient_data"]
    return {
        "ruleId": f"chk_{idx}", "ruleName": name, "category": cats[idx % len(cats)],
        "causeKind": "upstream_propagation", "causeSummary": (
            "上游站點 S010 Gate Oxide Deposition 直接修改連動（thickness: 200 → 170 nm）；"
            "後續移除 120 nm 與沉積 100 nm 設定未變，清單長名稱與原因追溯須完整換行不溢出"
        ),
        "baselineStatus": "ng", "compareStatus": "ng",
        "baselineValue": 150 if idx % 2 else 80,
        "compareValue": 0.15 if idx % 2 else 50,
        "unit": "μm" if idx % 2 else "nm",
        "baselineLimitsText": "≥ 160 nm", "compareLimitsText": "≥ 0.16 μm",
        "baselineSpecVersion": "spec-v1", "compareSpecVersion": "spec-v2",
        "specMappingStatus": "missing_spec" if idx == 6 else "matched",
        "stepCode": f"S{10 + idx * 10:03d}",
    }


def _collect_texts(prs: Presentation) -> list[str]:
    out: list[str] = []
    for slide in prs.slides:
        for shp in slide.shapes:
            if shp.has_table:
                for row in shp.table.rows:
                    for cell in row.cells:
                        out.append(cell.text)
            if shp.has_text_frame:
                out.append(shp.text_frame.text)
    return out


def test_pptx_pagination_keeps_all_12_engineering_diffs_and_7_ng_in_order():
    eng_labels = [f"工程特徵 {i:02d} · Gate Oxide / Trench Depth / 超長參數名稱說明" for i in range(1, 13)]
    ng_names = [f"NG Rule {i:02d} · 超長規格規則名稱與上游原因追溯檢查" for i in range(1, 8)]
    report = _make_report([_eng(lbl, i + 1) for i, lbl in enumerate(eng_labels)],
                          [_ng(name, i + 1) for i, name in enumerate(ng_names)])

    pptx_bytes, filename, meta = build_comparison_pptx({
        "docName": "SPS_P4W2_12x7", "pubStyle": "corporate", "report": report,
    })
    assert filename == "SPS_P4W2_12x7_comparison.pptx"
    assert meta["slideCount"] >= 3
    assert meta["editableDrawingML"] is True
    assert meta["referenceImageStripped"] is True
    assert meta["engineeringDetailCount"] == 12
    assert meta["ngDetailCount"] == 7

    prs = Presentation(io.BytesIO(pptx_bytes))
    assert len(prs.slides) == meta["slideCount"]
    all_text = _collect_texts(prs)
    joined = "\n".join(all_text)
    assert "SECRET" not in joined
    assert "0.35" in joined and "23.33%" in joined

    # Exact ordered itemized labels on detail pages (tables whose first header cell is '#');
    # no omissions and no duplicates.
    eng_detail_rows: list[str] = []
    for slide in prs.slides:
        for shp in slide.shapes:
            if shp.has_table and shp.table.cell(0, 0).text == "#":
                for row in list(shp.table.rows)[1:]:
                    assert row.cells[0].text.startswith("#")
                    eng_detail_rows.append(row.cells[1].text)
    assert len(eng_detail_rows) == 12
    for i, expected in enumerate(eng_labels, start=1):
        assert eng_detail_rows[i - 1] == expected

    ng_detail_texts = [t for t in all_text if t.startswith("#") and "NG Rule" in t]
    assert len(ng_detail_texts) == 7
    for i, expected in enumerate(ng_names, start=1):
        assert ng_detail_texts[i - 1].startswith(f"#{i} [")
        assert expected in ng_detail_texts[i - 1]

    # Geometry safety: no shape outside slide bounds and no overlapping NG card rectangles on any slide.
    for slide in prs.slides:
        ng_cards = []
        for shp in slide.shapes:
            assert shp.left >= -Inches(0.01)
            assert shp.top >= -Inches(0.01)
            assert (shp.left + shp.width) <= Inches(SLIDE_W) + Inches(0.02)
            assert (shp.top + shp.height) <= Inches(SLIDE_H) + Inches(0.02)
            if shp.name.startswith("NG Card:"):
                ng_cards.append((shp.top, shp.top + shp.height))
        ng_cards.sort()
        for (_, prev_bottom), (next_top, _) in zip(ng_cards, ng_cards[1:]):
            assert next_top >= prev_bottom - 1000  # no card overlap

    picture_count = sum(1 for slide in prs.slides for shp in slide.shapes if shp.shape_type == 13)
    assert picture_count == 0


def test_pptx_small_case_and_no_ng_have_no_empty_detail_slides():
    report = _make_report([_eng("Trench Depth", 1), _eng("Gate Oxide", 2)], [], banner="無新增工程規格異常")
    report["ngSummary"].update({"banner": "無新增工程規格異常", "newNg": 0, "persistentNg": 0,
                                "needsReview": 0, "insufficientData": 2})
    pptx_bytes, _, meta = build_comparison_pptx({"docName": "Small_Case", "report": report})
    assert meta["slideCount"] == 2
    assert meta["engineeringDetailCount"] == 2
    assert meta["ngDetailCount"] == 0
    prs = Presentation(io.BytesIO(pptx_bytes))
    assert len(prs.slides) == 2
    joined = "\n".join(_collect_texts(prs))
    assert "無新增或持續 NG" in joined
    assert "#1" not in joined and "#2" not in joined
