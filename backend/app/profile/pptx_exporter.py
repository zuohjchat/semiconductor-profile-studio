"""Native editable DrawingML PowerPoint (.pptx) exporter for Semiconductor Profile Studio."""
from __future__ import annotations

import io
import math
from typing import Any

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt

STYLE_PALETTES: dict[str, dict[str, tuple[str, str]]] = {
    "corporate": {
        "substrate": ("#D7DEE8", "#475569"), "epi_n": ("#E2EBF5", "#3B6EA5"),
        "epi_n2": ("#CFE0F5", "#2B5B8F"), "p_base": ("#F8D7DA", "#A94442"),
        "p_well": ("#FADBD8", "#943126"), "p_shield": ("#E8DAEF", "#6C3483"),
        "n_source": ("#D4EFDF", "#1E8449"), "csl": ("#D6EAF8", "#21618C"),
        "oxide": ("#FFF3CD", "#B7950B"), "nitride": ("#D1F2EB", "#117864"),
        "poly_n": ("#FDEBD0", "#AF601A"), "poly_p": ("#F5CBA7", "#935116"),
        "metal": ("#CFD8DC", "#37474F"), "algan": ("#D1C4E9", "#512DA8"),
        "gan_channel": ("#C5CAE9", "#303F9F"), "passivation": ("#ECEFF1", "#607D8B"),
        "photoresist": ("#F8BBD0", "#AD1457"),
    },
    "ieee": {
        "substrate": ("#E5E7EB", "#111827"), "epi_n": ("#F3F4F6", "#1F2937"),
        "epi_n2": ("#E5E7EB", "#1F2937"), "p_base": ("#FDE2E2", "#7F1D1D"),
        "p_well": ("#FEE2E2", "#7F1D1D"), "p_shield": ("#EDE9FE", "#4C1D95"),
        "n_source": ("#DCFCE7", "#14532D"), "csl": ("#E0F2FE", "#0C4A6E"),
        "oxide": ("#FEF9C3", "#713F12"), "nitride": ("#CCFBF1", "#134E4A"),
        "poly_n": ("#FFEDD5", "#7C2D12"), "poly_p": ("#FED7AA", "#7C2D12"),
        "metal": ("#D1D5DB", "#111827"), "algan": ("#E9D5FF", "#3B0764"),
        "gan_channel": ("#DBEAFE", "#1E3A8A"), "passivation": ("#F1F5F9", "#334155"),
        "photoresist": ("#FCE7F3", "#831843"),
    },
    "monochrome": {
        "substrate": ("#D9D9D9", "#111111"), "epi_n": ("#F2F2F2", "#111111"),
        "epi_n2": ("#E6E6E6", "#111111"), "p_base": ("#CCCCCC", "#111111"),
        "p_well": ("#C0C0C0", "#111111"), "p_shield": ("#B3B3B3", "#111111"),
        "n_source": ("#E0E0E0", "#111111"), "csl": ("#EAEAEA", "#111111"),
        "oxide": ("#FFFFFF", "#111111"), "nitride": ("#DADADA", "#111111"),
        "poly_n": ("#A6A6A6", "#111111"), "poly_p": ("#999999", "#111111"),
        "metal": ("#8C8C8C", "#111111"), "algan": ("#D4D4D4", "#111111"),
        "gan_channel": ("#E8E8E8", "#111111"), "passivation": ("#F5F5F5", "#111111"),
        "photoresist": ("#BDBDBD", "#111111"),
    },
}

MATERIAL_LABELS: dict[str, str] = {
    "substrate": "Substrate", "epi_n": "N⁻ Drift / EPI", "epi_n2": "N-EPI 2",
    "p_base": "P-Base", "p_well": "P-Well", "p_shield": "P⁺ Shield",
    "n_source": "N⁺ Source", "csl": "CSL", "oxide": "Gate / Field Oxide (SiO₂)",
    "nitride": "Si₃N₄", "poly_n": "N⁺ Poly-Si", "poly_p": "P⁺ Poly / Field Plate",
    "metal": "Contact Metal", "algan": "AlGaN Barrier", "gan_channel": "GaN Channel",
    "passivation": "Passivation", "photoresist": "Photoresist",
}


def _rgb(hex_color: str) -> RGBColor:
    h = hex_color.lstrip("#")
    return RGBColor(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _mat_colors(style: str, mat: str) -> tuple[RGBColor, RGBColor]:
    pal = STYLE_PALETTES.get(style, STYLE_PALETTES["corporate"])
    fill_h, stroke_h = pal.get(mat, ("#E2E8F0", "#334155"))
    return _rgb(fill_h), _rgb(stroke_h)


def _add_polygon(slide, pts: list[tuple[float, float]], fill_rgb: RGBColor | None, stroke_rgb: RGBColor, width_pt: float = 1.0):
    if len(pts) < 3:
        return None
    builder = slide.shapes.build_freeform(Inches(pts[0][0]), Inches(pts[0][1]))
    builder.add_line_segments([(Inches(x), Inches(y)) for x, y in pts[1:]], close=True)
    shape = builder.convert_to_shape()
    if fill_rgb is not None:
        shape.fill.solid()
        shape.fill.fore_color.rgb = fill_rgb
    else:
        shape.fill.background()
    shape.line.color.rgb = stroke_rgb
    shape.line.width = Pt(width_pt)
    return shape


def _add_label(slide, x: float, y: float, w: float, h: float, text: str, font_pt: float = 9.5, color: str = "#1E293B", bold: bool = False):
    if not text:
        return
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(max(w, 0.4)), Inches(max(h, 0.22)))
    tf = tb.text_frame
    tf.word_wrap = False
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = Inches(0.02)
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    run = p.add_run()
    run.text = text
    run.font.name = "Calibri"
    run.font.size = Pt(font_pt)
    run.font.bold = bold
    run.font.color.rgb = _rgb(color)


def _render_trench(slide, node: dict[str, Any], pub_style: str, sx, sy, sw, used_mats: list[str]) -> int:
    x, y, w, h = float(node["x"]), float(node["y"]), float(node["w"]), float(node["h"])
    taper = float(node.get("taper", 0))
    ox_t = max(float(node.get("oxideThick", 0)), 0.0)
    for m in (node.get("oxideMat"), node.get("fillMat")):
        if m and m not in used_mats:
            used_mats.append(m)
    outer_pts = [(sx(x), sy(y)), (sx(x + w), sy(y)), (sx(x + w - taper), sy(y + h)), (sx(x + taper), sy(y + h))]
    ox_fill, ox_stroke = _mat_colors(pub_style, node.get("oxideMat", "oxide"))
    _add_polygon(slide, outer_pts, ox_fill, ox_stroke, 1.0)
    count = 1
    if ox_t * 2 < w - taper * 2:
        bottom_pad = 0.0 if node.get("bottomEtch") else ox_t
        fill_top = y + h * (1.0 - max(0.05, min(1.0, float(node.get("fillHeightRatio", 0.9)))))
        inner_pts = [
            (sx(x + ox_t), sy(fill_top)), (sx(x + w - ox_t), sy(fill_top)),
            (sx(x + w - taper - ox_t), sy(y + h - bottom_pad)), (sx(x + taper + ox_t), sy(y + h - bottom_pad)),
        ]
        f_fill, f_stroke = _mat_colors(pub_style, node.get("fillMat", "poly_n"))
        _add_polygon(slide, inner_pts, f_fill, f_stroke, 0.8)
        count += 1
    if node.get("name"):
        _add_label(slide, sx(x), sy(y + h * 0.42), sw(w), 0.24, node["name"], 8.5, "#1E293B", False)
        count += 1
    return count


def _render_node_to_slide(slide, node: dict[str, Any], pub_style: str, sx, sy, sw, used_mats: list[str]) -> tuple[int, bool]:
    ntype = node.get("type")
    if ntype == "trench":
        return _render_trench(slide, node, pub_style, sx, sy, sw, used_mats), False
    if ntype == "layer":
        if node.get("mat") and node["mat"] not in used_mats:
            used_mats.append(node["mat"])
        fill_c, stroke_c = _mat_colors(pub_style, node.get("mat", "substrate"))
        shp = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(sx(node["x"])), Inches(sy(node["y"])), Inches(sw(node["w"])), Inches(sw(node["h"])))
        shp.fill.solid(); shp.fill.fore_color.rgb = fill_c; shp.line.color.rgb = stroke_c; shp.line.width = Pt(1.0)
        lbl = node.get("label") or ""
        if node.get("physicalSpec"):
            lbl = f"{lbl} ({node['physicalSpec']})" if lbl else node["physicalSpec"]
        if lbl:
            _add_label(slide, sx(node["x"]), sy(node["y"] + node["h"] * 0.35), sw(node["w"]), 0.25, lbl, 9.5, "#0F172A", True)
            return 2, False
        return 1, False
    if ntype == "branch":
        ox0, oy0, ang, length = float(node["originX"]), float(node["originY"]), math.radians(float(node.get("angleDeg", 45))), float(node.get("length", 80))
        ew, tw = float(node.get("entryW", 24)) / 2, float(node.get("tipW", 14)) / 2
        dx, dy = math.cos(ang), math.sin(ang); nx, ny = -dy, dx; ex, ey = ox0 + dx * length, oy0 + dy * length
        pts = [(sx(ox0 + nx * ew), sy(oy0 + ny * ew)), (sx(ex + nx * tw), sy(ey + ny * tw)), (sx(ex - nx * tw), sy(ey - ny * tw)), (sx(ox0 - nx * ew), sy(oy0 - ny * ew))]
        if node.get("fillMat") and node["fillMat"] not in used_mats:
            used_mats.append(node["fillMat"])
        _add_polygon(slide, pts, *_mat_colors(pub_style, node.get("fillMat", "poly_n")), 1.0)
        return 1, False
    if ntype == "implant":
        if node.get("mat") and node["mat"] not in used_mats:
            used_mats.append(node["mat"])
        fill_c, stroke_c = _mat_colors(pub_style, node.get("mat", "p_shield"))
        shp = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(sx(node["x"])), Inches(sy(node["y"])), Inches(sw(node["w"])), Inches(sw(node["h"])))
        shp.fill.solid(); shp.fill.fore_color.rgb = fill_c; shp.line.color.rgb = stroke_c; shp.line.width = Pt(1.0)
        if node.get("label"):
            _add_label(slide, sx(node["x"]), sy(node["y"] + node["h"] * 0.25), sw(node["w"]), 0.22, node["label"], 8.5, "#1E293B", True)
            return 2, False
        return 1, False
    if ntype == "path" and len(node.get("anchors") or []) >= 3:
        if node.get("mat") and node["mat"] not in used_mats:
            used_mats.append(node["mat"])
        fill_c, stroke_c = _mat_colors(pub_style, node.get("mat", "oxide"))
        _add_polygon(slide, [(sx(a["x"]), sy(a["y"])) for a in node["anchors"]], None if node.get("strokeOnly") else fill_c, stroke_c, 1.0)
        return 1, True
    if ntype == "callout":
        _add_label(slide, sx(node["tx"]) - 0.5, sy(node["ty"]) - 0.14, 1.4, 0.28, node.get("text", ""), 9.0, "#0F172A", True)
        return 1, False
    if ntype == "dimension":
        mx, my = (sx(float(node["x1"])) + sx(float(node["x2"]))) / 2, (sy(float(node["y1"])) + sy(float(node["y2"]))) / 2
        _add_label(slide, mx - 0.5, my - 0.16, 1.1, 0.24, node.get("label", ""), 8.5, "#B91C1C", True)
        return 1, False
    return 0, False


def _render_legend(slide, used_mats: list[str], pub_style: str) -> int:
    lx, ly = 10.75, 0.95
    _add_label(slide, lx, ly, 2.2, 0.28, "Material Legend", 10.5, "#0F172A", True)
    count = 1
    for idx, mat in enumerate(used_mats[:14]):
        row_y = ly + 0.34 + idx * 0.34
        fill_c, stroke_c = _mat_colors(pub_style, mat)
        swatch = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(lx + 0.08), Inches(row_y + 0.04), Inches(0.26), Inches(0.18))
        swatch.fill.solid(); swatch.fill.fore_color.rgb = fill_c; swatch.line.color.rgb = stroke_c; swatch.line.width = Pt(0.8)
        tb = slide.shapes.add_textbox(Inches(lx + 0.4), Inches(row_y), Inches(1.95), Inches(0.26))
        r = tb.text_frame.paragraphs[0].add_run()
        r.text = MATERIAL_LABELS.get(mat, mat); r.font.name = "Calibri"; r.font.size = Pt(8.5); r.font.color.rgb = _rgb("#334155")
        count += 2
    return count


def _render_artboard_slide(slide, doc: dict[str, Any], ab: dict[str, Any], pub_style: str, nodes: dict[str, Any]) -> tuple[int, bool]:
    ab_w, ab_h = max(float(ab.get("width", 840)), 100.0), max(float(ab.get("height", 520)), 100.0)
    ox, oy = 0.45, 0.95
    scale = min(10.1 / ab_w, 6.1 / ab_h)
    sx = lambda px: ox + float(px) * scale
    sy = lambda py: oy + float(py) * scale
    sw = lambda pw: max(float(pw) * scale, 0.04)

    title_text = f"{doc.get('name', 'Profile')}  —  {ab.get('name', 'Artboard')}"
    if ab.get("subtitle"):
        title_text += f" ({ab['subtitle']})"
    tb = slide.shapes.add_textbox(Inches(0.45), Inches(0.22), Inches(9.5), Inches(0.5))
    r = tb.text_frame.paragraphs[0].add_run()
    r.text = title_text; r.font.name = "Calibri"; r.font.size = Pt(16); r.font.bold = True; r.font.color.rgb = _rgb("#0F172A")
    shapes_added = 1

    if ab.get("scaleMode", "schematic") == "engineering_schematic" or ab.get("styleOverrides", {}).get("nonUniformHint"):
        badge = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(10.0), Inches(0.24), Inches(2.9), Inches(0.36))
        badge.fill.solid(); badge.fill.fore_color.rgb = _rgb("#FEF3C7"); badge.line.color.rgb = _rgb("#D97706")
        bp = badge.text_frame.paragraphs[0]; bp.alignment = PP_ALIGN.CENTER
        br = bp.add_run()
        br.text = "非等比例工程示意 (Not to Scale)"; br.font.name = "Calibri"; br.font.size = Pt(9.5); br.font.bold = True; br.font.color.rgb = _rgb("#92400E")
        shapes_added += 1

    paper = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(ox), Inches(oy), Inches(ab_w * scale), Inches(ab_h * scale))
    paper.fill.solid(); paper.fill.fore_color.rgb = _rgb("#FFFFFF"); paper.line.color.rgb = _rgb("#CBD5E1"); paper.line.width = Pt(1.0)
    shapes_added += 1

    used_mats: list[str] = []
    used_bezier = False
    for nid in ab.get("nodeIds") or []:
        node = nodes.get(nid)
        if not node or node.get("visible") is False:
            continue
        added, bez = _render_node_to_slide(slide, node, pub_style, sx, sy, sw, used_mats)
        shapes_added += added
        used_bezier = used_bezier or bez
    shapes_added += _render_legend(slide, used_mats, pub_style)
    return shapes_added, used_bezier


def export_document_to_pptx(doc: dict[str, Any], artboard_ids: list[str] | None = None) -> tuple[bytes, dict[str, Any]]:
    """Export ProfileDocument to native editable DrawingML .pptx bytes + export metadata."""
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    pub_style = str(doc.get("pubStyle") or "corporate")
    nodes = doc.get("nodes") or {}
    artboards = doc.get("artboards") or []
    if artboard_ids:
        target_set = set(artboard_ids)
        artboards = [a for a in artboards if a.get("id") in target_set]
    if not artboards:
        raise ValueError("找不到可匯出的畫板")

    total_shapes, used_bezier = 0, False
    for ab in artboards:
        cnt, bez = _render_artboard_slide(prs.slides.add_slide(prs.slide_layouts[6]), doc, ab, pub_style, nodes)
        total_shapes += cnt
        used_bezier = used_bezier or bez

    limitations: list[str] = []
    if used_bezier:
        limitations.append("自由 Bézier 曲線節點已轉換為可編輯 DrawingML 多邊形頂點")
    if pub_style == "ieee":
        limitations.append("SVG Hatch 紋理在原生 DrawingML 中降級為對應低彩度實色與圖例標示")
    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue(), {"slideCount": len(artboards), "shapeCount": total_shapes, "limitations": limitations}
