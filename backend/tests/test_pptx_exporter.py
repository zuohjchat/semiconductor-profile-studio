"""Unit & contract tests for native editable DrawingML PowerPoint (.pptx) visual publisher."""
from __future__ import annotations

import io
import pytest
from pptx import Presentation
from pptx.oxml.ns import qn

from app.profile.pptx_exporter import export_document_to_pptx
from app.profile.pptx_materials import MATERIALS


def _complex_test_doc(pub_style: str = "corporate") -> dict:
    return {
        "schemaVersion": "1.0.0",
        "id": "doc_test_visual",
        "name": "SiC_Review_CAD",
        "updatedAt": "2027-01-01T00:00:00.000Z",
        "pubStyle": pub_style,
        "activeArtboardId": "ab_1",
        "artboards": [
            {
                "id": "ab_1",
                "name": "Baseline · SHG-DTMOS",
                "subtitle": "Split-Gate + Branch + Inset",
                "width": 920,
                "height": 560,
                "scaleMode": "engineering_schematic",
                "nodeIds": [
                    "l_sub", "l_drift", "l_thin", "tr_split", "tr_step",
                    "br_1", "imp_1", "p_open", "p_closed",
                    "arr_1", "cal_l", "cal_r", "dim_1", "brk_1", "sec_1", "ins_1", "hidden_1",
                ],
            },
            {
                "id": "ab_2",
                "name": "Exp-B · Variant",
                "width": 920,
                "height": 560,
                "scaleMode": "calibrated",
                "nodeIds": ["l_sub", "tr_split"],
            },
        ],
        "nodes": {
            "l_sub": {"id": "l_sub", "type": "layer", "name": "Substrate", "x": 70, "y": 440, "w": 570, "h": 70, "mat": "n_sub", "label": "N⁺ 4H-SiC Substrate", "thin": False, "visible": True},
            "l_drift": {"id": "l_drift", "type": "layer", "name": "Drift", "x": 70, "y": 240, "w": 570, "h": 200, "mat": "n_drift", "label": "N⁻ Drift (8×10¹⁵ cm⁻³)", "thin": False, "visible": True},
            "l_thin": {"id": "l_thin", "type": "layer", "name": "AlGaN", "x": 70, "y": 232, "w": 570, "h": 8, "mat": "algan", "label": "13 nm Al₀.₂₃Ga₀.₇₇N", "thin": True, "physicalSpec": "13 nm", "visible": True},
            "tr_split": {"id": "tr_split", "type": "trench", "name": "Split Gate", "x": 290, "y": 120, "w": 120, "h": 160, "taper": 6, "radius": 12, "oxideThick": 10, "bottomEtch": False, "splitPoly": True, "oxideMat": "oxide", "fillMat": "poly_n", "lowerFillMat": "poly_p", "fillHeightRatio": 0.94, "visible": True},
            "tr_step": {"id": "tr_step", "type": "trench", "name": "Stepped", "x": 120, "y": 120, "w": 90, "h": 140, "taper": 4, "radius": 8, "oxideThick": 10, "bottomEtch": False, "splitPoly": False, "stepped": {"depthRatio": 0.5, "inset": 10}, "oxideMat": "oxide", "fillMat": "poly_n", "lowerFillMat": "poly_p", "fillHeightRatio": 0.9, "visible": True},
            "br_1": {"id": "br_1", "type": "branch", "name": "Tilted Branch", "originX": 410, "originY": 240, "angleDeg": 30, "length": 70, "entryW": 18, "tipW": 10, "lockMode": "free", "oxideThick": 4, "oxideMat": "oxide", "fillMat": "p_shield", "visible": True},
            "imp_1": {"id": "imp_1", "type": "implant", "name": "P+ Shield", "x": 286, "y": 280, "w": 128, "h": 24, "radius": 8, "mat": "p_shield", "label": "P⁺ Shield", "visible": True},
            "p_open": {
                "id": "p_open", "type": "path", "name": "Open Bezier", "closed": False, "strokeOnly": True, "mat": "p_shield", "visible": True,
                "anchors": [
                    {"x": 160, "y": 250, "outHandle": {"x": 190, "y": 295}},
                    {"x": 260, "y": 310, "inHandle": {"x": 225, "y": 325}},
                ],
            },
            "p_closed": {
                "id": "p_closed", "type": "path", "name": "Closed Spacer", "closed": True, "strokeOnly": False, "mat": "sinx", "visible": True,
                "anchors": [{"x": 270, "y": 115}, {"x": 290, "y": 115}, {"x": 280, "y": 132}, {"x": 270, "y": 132}],
            },
            "arr_1": {"id": "arr_1", "type": "arrowGroup", "name": "RIE Arrows", "x": 310, "y": 25, "w": 80, "h": 38, "count": 4, "label": "Dry Ox / RIE", "visible": True},
            "cal_l": {"id": "cal_l", "type": "callout", "name": "Left Callout", "x": 275, "y": 120, "tx": 110, "ty": 80, "text": "ILD SiO₂ (80 nm)", "visible": True},
            "cal_r": {"id": "cal_r", "type": "callout", "name": "Right Callout", "x": 410, "y": 170, "tx": 470, "ty": 150, "text": "Gate SiO₂ (50 ± 5 nm)", "visible": True},
            "dim_1": {"id": "dim_1", "type": "dimension", "name": "Gate Width", "x1": 290, "y1": 90, "x2": 410, "y2": 90, "label": "W_G = 0.90 μm", "visible": True},
            "brk_1": {"id": "brk_1", "type": "breakLine", "name": "Sub Break", "x1": 62, "y1": 475, "x2": 648, "y2": 475, "orientation": "horizontal", "amplitude": 8, "visible": True},
            "sec_1": {"id": "sec_1", "type": "sectionLine", "name": "Section A-A'", "x1": 58, "y1": 360, "x2": 652, "y2": 360, "label": "A–A'", "kind": "section", "visible": True},
            "ins_1": {"id": "ins_1", "type": "insetZoom", "name": "Detail A", "x": 360, "y": 220, "w": 70, "h": 70, "viewX": 680, "viewY": 100, "viewW": 210, "viewH": 210, "zoom": 2.4, "label": "Detail A (2.4×)", "visible": True},
            "hidden_1": {"id": "hidden_1", "type": "callout", "name": "Secret", "x": 100, "y": 100, "tx": 150, "ty": 80, "text": "DO_NOT_EXPORT", "visible": False},
        },
    }


@pytest.mark.parametrize("style", ["corporate", "ieee", "cad", "monochrome"])
def test_all_four_styles_pure_drawingml_and_complete_nodes(style: str):
    data, meta = export_document_to_pptx(_complex_test_doc(style))
    assert meta["slideCount"] == 2
    assert meta["pubStyle"] == style

    prs = Presentation(io.BytesIO(data))
    assert len(prs.slides) == 2
    slide = prs.slides[0]

    # Zero raster pictures — even with insetZoom!
    assert all(str(s.shape_type) != "PICTURE (13)" for s in slide.shapes)

    names = [s.name for s in slide.shapes]
    texts = [s.text_frame.text for s in slide.shapes if s.has_text_frame]

    # Verify previously-ignored node types are all present as native DrawingML shapes
    assert any(n.startswith("Arrow ") for n in names)
    assert any("Dry Ox / RIE" in t for t in texts)
    assert any(n.startswith("Inset Frame Bg:") for n in names)
    assert any(n.startswith("Inset Layer:") or n.startswith("Inset Trench") for n in names)
    assert any("Detail A (2.4×)" in t for t in texts)
    assert any(n.startswith("Section Line:") for n in names)
    assert any(n.startswith("Break Line:") for n in names)
    assert any(n.startswith("Trench Upper Gate:") for n in names)
    assert any(n.startswith("Callout Leader:") for n in names)
    assert any(n.startswith("Dimension Line:") for n in names)

    # Hidden node excluded
    assert not any("DO_NOT_EXPORT" in t for t in texts)

    # Native pattern fills present in IEEE and Monochrome styles
    has_patt = any(s._element.find(".//" + qn("a:pattFill")) is not None for s in slide.shapes)
    if style in ("ieee", "monochrome"):
        assert has_patt
    else:
        assert not has_patt

    # Native superscript/subscript baseline emitted for W_G / N+ / SiO2, while filename SiC_Review_CAD stays intact
    sub_baselines = [
        r.get("baseline")
        for s in slide.shapes
        for r in s._element.findall(".//" + qn("a:rPr"))
        if r.get("baseline") is not None
    ]
    assert "30000" in sub_baselines
    assert "-25000" in sub_baselines
    assert any("SiC_Review_CAD" in t for t in texts)


def test_artboard_filtering_and_legacy_material_aliases():
    doc = _complex_test_doc("corporate")
    doc["nodes"]["l_sub"]["mat"] = "substrate"
    data, meta = export_document_to_pptx(doc, artboard_ids=["ab_2"])
    assert meta["slideCount"] == 1
    prs = Presentation(io.BytesIO(data))
    assert len(prs.slides) == 1
    texts = [s.text_frame.text for s in prs.slides[0].shapes if s.has_text_frame]
    assert any("N+ Substrate" in t or "N⁺ Substrate" in t for t in texts)


@pytest.mark.parametrize(("non_uniform", "scale_label"), [(True, "Not to Scale"), (False, "Calibrated Scale")])
def test_calibrated_artboard_scale_label_respects_non_uniform_hint(non_uniform, scale_label):
    doc = _complex_test_doc()
    doc["artboards"][1]["styleOverrides"] = {"nonUniformHint": non_uniform}
    data, _ = export_document_to_pptx(doc, artboard_ids=["ab_2"])
    slide = Presentation(io.BytesIO(data)).slides[0]
    texts = {shape.name: shape.text for shape in slide.shapes if shape.has_text_frame}
    assert texts["Sidebar: Scale Meta"].startswith(f"Scale: {scale_label}")
    if non_uniform:
        assert "非等比例工程示意" in texts["Scale Warning Text"]
        assert all("Calibrated Scale" not in text for text in texts.values())
    else:
        assert "Scale Warning Text" not in texts


def test_legend_discloses_overflow_without_omitting_drawing_shapes():
    doc = _complex_test_doc()
    materials = [*MATERIALS, "legacy_custom_oxide"]
    doc["nodes"] = {
        mat: {**doc["nodes"]["l_sub"], "id": mat, "name": mat, "mat": mat, "y": 22 * index}
        for index, mat in enumerate(materials)
    }
    doc["artboards"][0]["nodeIds"] = materials
    data, _ = export_document_to_pptx(doc, artboard_ids=["ab_1"])
    slide = Presentation(io.BytesIO(data)).slides[0]
    names = [shape.name for shape in slide.shapes]
    notice = next(shape for shape in slide.shapes if shape.name == "Sidebar: Legend Overflow")
    assert len([name for name in names if name.startswith("Legend Swatch:")]) == 17
    assert notice.text == "+1 not listed (圖例省略)"
    assert any("legacy_custom_oxide" in name for name in names if not name.startswith("Legend"))
