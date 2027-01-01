"""Executive-grade native editable DrawingML PowerPoint (.pptx) publisher for Semiconductor Profile Studio."""
from __future__ import annotations

import io
import math
import re
from typing import Any

from lxml import etree
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.dml import MSO_LINE_DASH_STYLE
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt

from .pptx_geometry import (
    Point,
    Polygon,
    build_branch_polygon,
    build_break_line_points,
    clip_polygon_to_rect,
    clip_polyline_to_rect,
    compute_trench_parts,
    discretize_bezier_path,
    rect_polygon,
    rounded_rect_polygon,
)

# Canonical material catalog mirrored 1:1 from frontend/src/features/profile/materials/catalog.ts
# Format: mat_id -> dict(name, short, corp, ieee, cad, mono, hatch, stroke, dark_text)
MATERIALS: dict[str, dict[str, Any]] = {
    "n_sub":     {"name": "N⁺ Substrate",      "short": "N⁺ Sub",    "corp": "#E2A44D", "ieee": "#D99B38", "cad": "#E8C589", "mono": "#D1D5DB", "hatch": "none",  "stroke": "#7A541C", "dark_text": False},
    "n_drift":   {"name": "N-Drift / Epi",     "short": "N-Drift",   "corp": "#F6E7B4", "ieee": "#F9F0C8", "cad": "#FAF4DC", "mono": "#F9FAFB", "hatch": "none",  "stroke": "#9B8746", "dark_text": False},
    "csl":       {"name": "CSL (N-Type)",      "short": "CSL",       "corp": "#F2C97D", "ieee": "#F2CA74", "cad": "#F5DCB0", "mono": "#F3F4F6", "hatch": "dots",  "stroke": "#996D24", "dark_text": False},
    "p_base":    {"name": "P-Base / P-Body",   "short": "P-Base",    "corp": "#7FB3D5", "ieee": "#6EA8D6", "cad": "#B5D4EA", "mono": "#E5E7EB", "hatch": "diagL", "stroke": "#2C5E85", "dark_text": False},
    "p_shield":  {"name": "P⁺ Shielding",      "short": "P⁺ Shield", "corp": "#3A6FA5", "ieee": "#2B5C94", "cad": "#7FA3CA", "mono": "#9CA3AF", "hatch": "diagR", "stroke": "#1B3B61", "dark_text": True},
    "n_source":  {"name": "N⁺ Source",         "short": "N⁺ Source", "corp": "#E68A5C", "ieee": "#E07A48", "cad": "#F0B697", "mono": "#D1D5DB", "hatch": "none",  "stroke": "#8C3F19", "dark_text": False},
    "oxide":     {"name": "Gate / Field SiO₂", "short": "SiO₂",      "corp": "#93C5BD", "ieee": "#75B5AA", "cad": "#C4E2DD", "mono": "#F3F4F6", "hatch": "fine",  "stroke": "#2E6A60", "dark_text": False},
    "poly_n":    {"name": "N⁺ Poly-Si",        "short": "N⁺ Poly",   "corp": "#D46A6A", "ieee": "#CC5656", "cad": "#E5A3A3", "mono": "#D1D5DB", "hatch": "cross", "stroke": "#782626", "dark_text": True},
    "poly_p":    {"name": "P⁺ Poly / FP",      "short": "P⁺ Poly",   "corp": "#8E9CC9", "ieee": "#7A8BC2", "cad": "#BDC6E3", "mono": "#E5E7EB", "hatch": "cross", "stroke": "#3C4A7A", "dark_text": True},
    "metal":     {"name": "Source Metal",      "short": "Metal",     "corp": "#B4BCC8", "ieee": "#A7B0BE", "cad": "#D4D9E1", "mono": "#E5E7EB", "hatch": "metal", "stroke": "#4B5563", "dark_text": False},
    "gan_buf":   {"name": "AlGaN/AlN Buffer",  "short": "Buffer",    "corp": "#6BB5E0", "ieee": "#55A4D4", "cad": "#A8D4EE", "mono": "#E5E7EB", "hatch": "horiz", "stroke": "#256085", "dark_text": False},
    "gan_i":     {"name": "i-GaN Channel",     "short": "i-GaN",     "corp": "#B7DCF2", "ieee": "#A8D3EE", "cad": "#D9EDF9", "mono": "#F9FAFB", "hatch": "none",  "stroke": "#487C9C", "dark_text": False},
    "algan":     {"name": "Al₀.₂₃Ga₀.₇₇N",     "short": "AlGaN",     "corp": "#2F80B8", "ieee": "#1F6DA3", "cad": "#6CA9D4", "mono": "#6B7280", "hatch": "none",  "stroke": "#164566", "dark_text": True},
    "p_gan":     {"name": "P-GaN Gate",        "short": "P-GaN",     "corp": "#225A8C", "ieee": "#1A4973", "cad": "#5987B0", "mono": "#9CA3AF", "hatch": "diagL", "stroke": "#102F4C", "dark_text": True},
    "sinx":      {"name": "SiNₓ Passivation",  "short": "SiNₓ",      "corp": "#46B3A5", "ieee": "#349E90", "cad": "#8FD6CD", "mono": "#E5E7EB", "hatch": "fine",  "stroke": "#1C635A", "dark_text": False},
    "si_sub":    {"name": "Si Substrate",      "short": "Si Sub",    "corp": "#949AA3", "ieee": "#848A94", "cad": "#BEC2C9", "mono": "#D1D5DB", "hatch": "none",  "stroke": "#464B54", "dark_text": False},
    "etch_zone": {"name": "Ohmic Etch Zone",   "short": "Etch Zone", "corp": "#E89258", "ieee": "#DF7F3E", "cad": "#F2BC97", "mono": "#E5E7EB", "hatch": "diagR", "stroke": "#8F4514", "dark_text": False},
}

# Backward-compatible legacy material ID aliases
LEGACY_MAT_ALIASES: dict[str, str] = {
    "substrate": "n_sub",
    "epi_n": "n_drift",
    "epi_n2": "csl",
    "p_well": "p_base",
    "nitride": "sinx",
    "gan_channel": "gan_i",
    "passivation": "sinx",
    "photoresist": "poly_n",
}

HATCH_TO_OOXML: dict[str, str] = {
    "cross": "diagCross",
    "diagL": "ltUpDiag",
    "diagR": "ltDnDiag",
    "fine": "ltHorz",
    "metal": "wdUpDiag",
    "horiz": "narHorz",
    "dots": "pct10",
}

STYLE_THEMES: dict[str, dict[str, Any]] = {
    "corporate": {
        "label": "Corporate Presentation",
        "slide_bg": "#F8FAFC",
        "paper_bg": "#FFFFFF",
        "paper_border": "#CBD5E1",
        "accent": "#1E3A8A",
        "border": "#334155",
        "stroke_pt": 0.95,
        "callout_dot": "#EA580C",
        "inset_box": "#2563EB",
        "font": "Segoe UI",
        "title_color": "#0F172A",
        "muted_color": "#475569",
        "card_bg": "#FFFFFF",
        "card_border": "#E2E8F0",
    },
    "ieee": {
        "label": "IEEE / Technical Paper",
        "slide_bg": "#FFFFFF",
        "paper_bg": "#FFFFFF",
        "paper_border": "#1F2937",
        "accent": "#111827",
        "border": "#1F2937",
        "stroke_pt": 1.1,
        "callout_dot": "#B91C1C",
        "inset_box": "#1D4ED8",
        "font": "Arial",
        "title_color": "#111827",
        "muted_color": "#374151",
        "card_bg": "#FFFFFF",
        "card_border": "#9CA3AF",
    },
    "cad": {
        "label": "CAD / Engineering Blueprint",
        "slide_bg": "#F1F5F9",
        "paper_bg": "#FFFFFF",
        "paper_border": "#1E293B",
        "accent": "#0F766E",
        "border": "#1E293B",
        "stroke_pt": 1.25,
        "callout_dot": "#0F766E",
        "inset_box": "#0F766E",
        "font": "Segoe UI",
        "title_color": "#0F172A",
        "muted_color": "#334155",
        "card_bg": "#F8FAFC",
        "card_border": "#94A3B8",
    },
    "monochrome": {
        "label": "Monochrome Print",
        "slide_bg": "#FFFFFF",
        "paper_bg": "#FFFFFF",
        "paper_border": "#111827",
        "accent": "#111827",
        "border": "#111827",
        "stroke_pt": 1.2,
        "callout_dot": "#111827",
        "inset_box": "#111827",
        "font": "Arial",
        "title_color": "#111827",
        "muted_color": "#374151",
        "card_bg": "#FFFFFF",
        "card_border": "#111827",
    },
}

_SUP_MAP = str.maketrans("⁺⁻⁰¹²³⁴⁵⁶⁷⁸⁹", "+-0123456789")
_SUB_MAP = str.maketrans("₀₁₂₃₄₅₆₇₈₉ₓ", "0123456789x")
_RICH_TOKEN_RE = re.compile(
    r"([⁺⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)"
    r"|([₀₁₂₃₄₅₆₇₈₉ₓ]+)"
    r"|(?<![A-Za-z0-9])[A-Za-z]_([A-Za-z0-9]{1,3})(?![A-Za-z0-9_])"
)


def _rgb(hex_color: str) -> RGBColor:
    h = hex_color.lstrip("#")
    return RGBColor(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _resolve_mat(mat_id: str | None) -> tuple[str, dict[str, Any]]:
    raw = str(mat_id or "n_drift")
    canon = LEGACY_MAT_ALIASES.get(raw, raw)
    if canon in MATERIALS:
        return canon, MATERIALS[canon]
    return raw, {
        "name": raw, "short": raw,
        "corp": "#CBD5E1", "ieee": "#E5E7EB", "cad": "#E2E8F0", "mono": "#E5E7EB",
        "hatch": "none", "stroke": "#334155", "dark_text": False,
    }


def _mat_fill_hex(mat_id: str, pub_style: str) -> str:
    _, m = _resolve_mat(mat_id)
    if pub_style == "ieee":
        return m["ieee"]
    if pub_style == "cad":
        return m["cad"]
    if pub_style == "monochrome":
        return m["mono"]
    return m["corp"]


def _mat_text_hex(mat_id: str, pub_style: str) -> str:
    canon, m = _resolve_mat(mat_id)
    if pub_style == "monochrome":
        return "#FFFFFF" if canon == "algan" else "#111827"
    if pub_style == "ieee" and m["hatch"] != "none":
        # Lighten readability on hatched fills for dark backgrounds vs light backgrounds
        return "#FFFFFF" if m["dark_text"] else "#0F172A"
    return "#FFFFFF" if m["dark_text"] else "#0F172A"


def _clear_shadow(shape) -> None:
    """Strip Office theme default drop shadow for crisp technical vector rendering."""
    shape.shadow.inherit = False
    sp = shape._element
    style = sp.find(qn("p:style"))
    if style is not None:
        eff = style.find(qn("a:effectRef"))
        if eff is not None:
            eff.set("idx", "0")
    sp_pr = sp.find(qn("p:spPr"))
    if sp_pr is not None:
        old_eff = sp_pr.find(qn("a:effectLst"))
        if old_eff is None:
            etree.SubElement(sp_pr, qn("a:effectLst"))


def _apply_material_fill(shape, mat_id: str, pub_style: str) -> bool:
    """Apply solid or native DrawingML pattern fill matching Website SVG style. Returns True if pattFill used."""
    _, m = _resolve_mat(mat_id)
    fill_hex = _mat_fill_hex(mat_id, pub_style)
    hatch = m["hatch"]
    use_pattern = pub_style in ("ieee", "monochrome") and hatch in HATCH_TO_OOXML

    if not use_pattern:
        shape.fill.solid()
        shape.fill.fore_color.rgb = _rgb(fill_hex)
        return False

    sp_pr = shape._element.find(qn("p:spPr"))
    if sp_pr is None:
        shape.fill.solid()
        shape.fill.fore_color.rgb = _rgb(fill_hex)
        return False

    for tag in ("a:noFill", "a:solidFill", "a:gradFill", "a:blipFill", "a:pattFill"):
        old = sp_pr.find(qn(tag))
        if old is not None:
            sp_pr.remove(old)

    fg_hex = "#111827" if pub_style == "monochrome" else m["stroke"]
    patt = etree.Element(qn("a:pattFill"), prst=HATCH_TO_OOXML[hatch])
    fg = etree.SubElement(patt, qn("a:fgClr"))
    etree.SubElement(fg, qn("a:srgbClr"), val=fg_hex.lstrip("#").upper())
    bg = etree.SubElement(patt, qn("a:bgClr"))
    etree.SubElement(bg, qn("a:srgbClr"), val=fill_hex.lstrip("#").upper())

    # Insert pattFill right before a:ln (valid OOXML spPr child ordering)
    ln = sp_pr.find(qn("a:ln"))
    if ln is not None:
        sp_pr.insert(list(sp_pr).index(ln), patt)
    else:
        eff = sp_pr.find(qn("a:effectLst"))
        if eff is not None:
            sp_pr.insert(list(sp_pr).index(eff), patt)
        else:
            sp_pr.append(patt)
    return True


def _set_line_arrows(connector, head: bool = False, tail: bool = False, arrow_type: str = "triangle", size: str = "med") -> None:
    """Attach native DrawingML arrowheads to a connector line in valid OOXML order."""
    sp_pr = connector._element.find(qn("p:spPr"))
    if sp_pr is None:
        return
    ln = sp_pr.find(qn("a:ln"))
    if ln is None:
        ln = etree.SubElement(sp_pr, qn("a:ln"))
    for tag in ("a:headEnd", "a:tailEnd"):
        old = ln.find(qn(tag))
        if old is not None:
            ln.remove(old)
    if head:
        etree.SubElement(ln, qn("a:headEnd"), type=arrow_type, w=size, len=size)
    if tail:
        etree.SubElement(ln, qn("a:tailEnd"), type=arrow_type, w=size, len=size)


def _set_line_dash(shape, prst: str) -> None:
    """Set OOXML preset dash pattern (dash, sysDash, sysDashDot, lgDashDot)."""
    sp_pr = shape._element.find(qn("p:spPr"))
    if sp_pr is None:
        return
    ln = sp_pr.find(qn("a:ln"))
    if ln is None:
        ln = etree.SubElement(sp_pr, qn("a:ln"))
    old = ln.find(qn("a:prstDash"))
    if old is not None:
        ln.remove(old)
    prst_el = etree.Element(qn("a:prstDash"), val=prst)
    # Insert before headEnd/tailEnd
    for after_tag in ("a:round", "a:bevel", "a:miter", "a:headEnd", "a:tailEnd"):
        el = ln.find(qn(after_tag))
        if el is not None:
            ln.insert(list(ln).index(el), prst_el)
            return
    ln.append(prst_el)


def _add_rich_runs(paragraph, text: str, font_name: str, font_pt: float, color_hex: str, bold: bool = False) -> None:
    """Emit native DrawingML runs with true superscript/subscript baselines for semiconductor notation."""
    pos = 0
    for m in _RICH_TOKEN_RE.finditer(text):
        if m.start() > pos:
            r = paragraph.add_run()
            r.text = text[pos:m.start()]
            r.font.name = font_name
            r.font.size = Pt(font_pt)
            r.font.bold = bold
            r.font.color.rgb = _rgb(color_hex)
        if m.group(1):  # Unicode superscript
            r = paragraph.add_run()
            r.text = m.group(1).translate(_SUP_MAP)
            r.font.name = font_name
            r.font.size = Pt(font_pt)
            r.font.bold = bold
            r.font.color.rgb = _rgb(color_hex)
            r._r.get_or_add_rPr().set("baseline", "30000")
        elif m.group(2):  # Unicode subscript
            r = paragraph.add_run()
            r.text = m.group(2).translate(_SUB_MAP)
            r.font.name = font_name
            r.font.size = Pt(font_pt)
            r.font.bold = bold
            r.font.color.rgb = _rgb(color_hex)
            r._r.get_or_add_rPr().set("baseline", "-25000")
        elif m.group(3):  # Engineering variable subscript (e.g. W_G, L_SD, t_ox)
            var_ch = m.group(0)[0]
            r0 = paragraph.add_run()
            r0.text = var_ch
            r0.font.name = font_name
            r0.font.size = Pt(font_pt)
            r0.font.bold = bold
            r0.font.color.rgb = _rgb(color_hex)
            r = paragraph.add_run()
            r.text = m.group(3)
            r.font.name = font_name
            r.font.size = Pt(font_pt)
            r.font.bold = bold
            r.font.color.rgb = _rgb(color_hex)
            r._r.get_or_add_rPr().set("baseline", "-25000")
        pos = m.end()
    if pos < len(text) or not text:
        r = paragraph.add_run()
        r.text = text[pos:]
        r.font.name = font_name
        r.font.size = Pt(font_pt)
        r.font.bold = bold
        r.font.color.rgb = _rgb(color_hex)


def _add_textbox(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    text: str,
    *,
    font_name: str = "Segoe UI",
    font_pt: float = 9.0,
    color: str = "#0F172A",
    bold: bool = False,
    align: PP_ALIGN = PP_ALIGN.CENTER,
    v_anchor: MSO_ANCHOR = MSO_ANCHOR.MIDDLE,
    wrap: bool = False,
    name: str | None = None,
):
    if not text:
        return None
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(max(w, 0.25)), Inches(max(h, 0.16)))
    _clear_shadow(tb)
    if name:
        tb.name = name
    tf = tb.text_frame
    tf.word_wrap = wrap
    tf.vertical_anchor = v_anchor
    tf.margin_left = tf.margin_right = Inches(0.03)
    tf.margin_top = tf.margin_bottom = Inches(0.01)
    p = tf.paragraphs[0]
    p.alignment = align
    _add_rich_runs(p, text, font_name, font_pt, color, bold=bold)
    return tb


def _add_polygon(
    slide,
    pts: list[Point],
    *,
    mat_id: str | None = None,
    fill_hex: str | None = None,
    pub_style: str = "corporate",
    stroke_hex: str = "#334155",
    width_pt: float = 1.0,
    closed: bool = True,
    dash: str | None = None,
    name: str | None = None,
) -> tuple[Any, bool]:
    min_pts = 3 if closed else 2
    if len(pts) < min_pts:
        return None, False
    builder = slide.shapes.build_freeform(Inches(pts[0][0]), Inches(pts[0][1]))
    builder.add_line_segments([(Inches(px), Inches(py)) for px, py in pts[1:]], close=closed)
    shape = builder.convert_to_shape()
    _clear_shadow(shape)
    if name:
        shape.name = name
    used_patt = False
    if closed and mat_id is not None:
        used_patt = _apply_material_fill(shape, mat_id, pub_style)
    elif closed and fill_hex is not None:
        shape.fill.solid()
        shape.fill.fore_color.rgb = _rgb(fill_hex)
    else:
        shape.fill.background()
    if width_pt > 0:
        shape.line.color.rgb = _rgb(stroke_hex)
        shape.line.width = Pt(width_pt)
        if dash:
            _set_line_dash(shape, dash)
    else:
        shape.line.fill.background()
    return shape, used_patt


def _add_rect(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    rounded: bool = False,
    radius_ratio: float | None = None,
    mat_id: str | None = None,
    fill_hex: str | None = None,
    pub_style: str = "corporate",
    stroke_hex: str | None = "#334155",
    width_pt: float = 1.0,
    dash: str | None = None,
    name: str | None = None,
) -> tuple[Any, bool]:
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shp = slide.shapes.add_shape(shape_type, Inches(x), Inches(y), Inches(max(w, 0.02)), Inches(max(h, 0.02)))
    _clear_shadow(shp)
    if name:
        shp.name = name
    if rounded and radius_ratio is not None and shp.adjustments:
        shp.adjustments[0] = max(0.0, min(0.5, radius_ratio))
    used_patt = False
    if mat_id is not None:
        used_patt = _apply_material_fill(shp, mat_id, pub_style)
    elif fill_hex is not None:
        shp.fill.solid()
        shp.fill.fore_color.rgb = _rgb(fill_hex)
    else:
        shp.fill.background()
    if stroke_hex and width_pt > 0:
        shp.line.color.rgb = _rgb(stroke_hex)
        shp.line.width = Pt(width_pt)
        if dash:
            _set_line_dash(shp, dash)
    else:
        shp.line.fill.background()
    return shp, used_patt


def _add_connector(
    slide,
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    *,
    color_hex: str = "#334155",
    width_pt: float = 1.0,
    dash: str | None = None,
    head_arrow: bool = False,
    tail_arrow: bool = False,
    arrow_size: str = "med",
    name: str | None = None,
):
    conn = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    _clear_shadow(conn)
    if name:
        conn.name = name
    conn.line.color.rgb = _rgb(color_hex)
    conn.line.width = Pt(width_pt)
    if dash:
        _set_line_dash(conn, dash)
    if head_arrow or tail_arrow:
        _set_line_arrows(conn, head=head_arrow, tail=tail_arrow, size=arrow_size)
    return conn


def _record_mat(used_mats: list[str], mat_id: str | None) -> None:
    if not mat_id:
        return
    canon, _ = _resolve_mat(mat_id)
    if canon not in used_mats:
        used_mats.append(canon)


def _estimate_pill_width(text: str, font_pt: float) -> float:
    """Estimate compact pill width in inches for engineering callouts and dimension labels."""
    return max(0.56, len(text) * font_pt * 0.0085 + 0.16)


def _add_hatched_label(
    slide,
    cx: float,
    cy: float,
    max_w: float,
    text: str,
    *,
    font_name: str,
    font_pt: float,
    color: str,
    bold: bool = True,
    with_halo: bool = False,
    name: str | None = None,
) -> int:
    """Place centered label; when with_halo=True (hatched IEEE/Monochrome fills), add a crisp white pill behind text."""
    if not text:
        return 0
    pill_w = min(max_w - 0.04, _estimate_pill_width(text, font_pt)) if max_w > 0.35 else _estimate_pill_width(text, font_pt)
    pill_h = max(0.18, font_pt * 0.022)
    count = 0
    if with_halo:
        _add_rect(
            slide, cx - pill_w / 2.0, cy - pill_h / 2.0, pill_w, pill_h,
            rounded=True, radius_ratio=0.18, fill_hex="#FFFFFF", stroke_hex=None, width_pt=0,
            name=f"{name} Halo" if name else None,
        )
        count += 1
    _add_textbox(
        slide, cx - max(pill_w, 0.30) / 2.0, cy - pill_h / 2.0, max(pill_w, 0.30), pill_h,
        text, font_name=font_name, font_pt=font_pt, color="#111827" if with_halo else color, bold=bold,
        name=name,
    )
    return count + 1


def _render_trench(slide, node: dict[str, Any], pub_style: str, theme: dict[str, Any], sx, sy, sw, used_mats: list[str]) -> int:
    parts = compute_trench_parts(node)
    outer: Polygon = parts["outer"]
    if not outer:
        return 0
    border = theme["border"]
    sw_pt = theme["stroke_pt"]
    font = theme["font"]
    node_name = node.get("name") or "Trench"
    count = 0

    ox_mat = node.get("oxideMat", "oxide")
    fill_mat = node.get("fillMat", "poly_n")
    lower_mat = node.get("lowerFillMat", "poly_p")
    if float(node.get("oxideThick", 0)) > 0:
        _record_mat(used_mats, ox_mat)
    _record_mat(used_mats, fill_mat)
    if node.get("splitPoly"):
        _record_mat(used_mats, lower_mat)

    # Outer cavity (white or oxide fill)
    outer_in = [(sx(px), sy(py)) for px, py in outer]
    if parts["oxide"]:
        _add_polygon(slide, outer_in, mat_id=ox_mat, pub_style=pub_style, stroke_hex=border, width_pt=sw_pt, name=f"Trench Oxide: {node_name}")
    else:
        _add_polygon(slide, outer_in, fill_hex="#FFFFFF", stroke_hex=border, width_pt=sw_pt, name=f"Trench Cavity: {node_name}")
    count += 1

    split = parts.get("split")
    ix, iy, iw, ih = parts["inner_box"]
    if split:
        # Lower poly / Field Plate
        lp = [(sx(px), sy(py)) for px, py in split["lower_poly"]]
        if lp:
            _add_polygon(slide, lp, mat_id=lower_mat, pub_style=pub_style, stroke_hex=border, width_pt=sw_pt, name=f"Trench Lower FP: {node_name}")
            count += 1
        # Inter-poly separator oxide
        rx, ry, rw, rh = split["sep_rect"]
        _add_rect(slide, sx(rx), sy(ry), sw(rw), sw(rh), mat_id=ox_mat, pub_style=pub_style, stroke_hex=border, width_pt=sw_pt * 0.85, name=f"Trench Inter-Poly Oxide: {node_name}")
        count += 1
        # Upper Gate Poly
        ux, uy, uw, uh = split["upper_rect"]
        _add_rect(slide, sx(ux), sy(uy), sw(uw), sw(uh), rounded=True, radius_ratio=0.04, mat_id=fill_mat, pub_style=pub_style, stroke_hex=border, width_pt=sw_pt, name=f"Trench Upper Gate: {node_name}")
        count += 1
        if iw >= 40:
            lbl_col = "#111827" if pub_style == "monochrome" else "#FFFFFF"
            halo_u = pub_style in ("ieee", "monochrome") and _resolve_mat(fill_mat)[1]["hatch"] in HATCH_TO_OOXML
            halo_l = pub_style in ("ieee", "monochrome") and _resolve_mat(lower_mat)[1]["hatch"] in HATCH_TO_OOXML
            count += _add_hatched_label(slide, sx(ux + uw / 2.0), sy(uy + uh / 2.0), sw(uw), "Gate", font_name=font, font_pt=8.5, color=lbl_col, bold=True, with_halo=halo_u, name=f"Label Gate: {node_name}")
            lx, ly, lw, lh = split["lower_box"]
            count += _add_hatched_label(slide, sx(lx + lw / 2.0), sy(ly + lh / 2.0), sw(lw), "P⁺ / FP", font_name=font, font_pt=8.0, color=lbl_col, bold=True, with_halo=halo_l, name=f"Label FP: {node_name}")
    elif parts["fill"]:
        fp = [(sx(px), sy(py)) for px, py in parts["fill"]]
        _add_polygon(slide, fp, mat_id=fill_mat, pub_style=pub_style, stroke_hex=border, width_pt=sw_pt, name=f"Trench Fill: {node_name}")
        count += 1
        if iw >= 34 and ih >= 28:
            _, fm = _resolve_mat(fill_mat)
            halo_f = pub_style in ("ieee", "monochrome") and fm["hatch"] in HATCH_TO_OOXML
            count += _add_hatched_label(
                slide,
                sx(ix + iw / 2.0), sy(iy + ih / 2.0), sw(iw),
                fm["short"],
                font_name=font,
                font_pt=8.0,
                color=_mat_text_hex(fill_mat, pub_style),
                bold=True,
                with_halo=halo_f,
                name=f"Label Fill: {node_name}",
            )
    return count


def _render_inset_zoom(
    slide,
    node: dict[str, Any],
    structural_nodes: list[dict[str, Any]],
    pub_style: str,
    theme: dict[str, Any],
    sx,
    sy,
    sw,
) -> int:
    """Render InsetZoom as 100% native editable DrawingML clipped vectors (zero raster images!)."""
    rx, ry, rw, rh = float(node["x"]), float(node["y"]), float(node["w"]), float(node["h"])
    vx, vy, vw, vh = float(node["viewX"]), float(node["viewY"]), float(node["viewW"]), float(node["viewH"])
    zoom = max(1.0, float(node.get("zoom", 2.0)))
    label = str(node.get("label") or f"Detail ({zoom:.1f}×)")
    border = theme["border"]
    sw_pt = theme["stroke_pt"]
    font = theme["font"]
    count = 0

    # Source capture dashed rectangle
    _add_rect(
        slide, sx(rx), sy(ry), sw(rw), sw(rh),
        fill_hex=None, stroke_hex=theme["inset_box"], width_pt=1.2, dash="dash",
        name=f"Inset Source Box: {label}",
    )
    count += 1

    # Projection connector lines (smart left/right side selection)
    if vx >= rx + rw:
        _add_connector(slide, sx(rx + rw), sy(ry), sx(vx), sy(vy), color_hex="#64748B", width_pt=0.85, dash="sysDash", name=f"Inset Link Top: {label}")
        _add_connector(slide, sx(rx + rw), sy(ry + rh), sx(vx), sy(vy + vh), color_hex="#64748B", width_pt=0.85, dash="sysDash", name=f"Inset Link Bot: {label}")
    else:
        _add_connector(slide, sx(rx), sy(ry), sx(vx + vw), sy(vy), color_hex="#64748B", width_pt=0.85, dash="sysDash", name=f"Inset Link Top: {label}")
        _add_connector(slide, sx(rx), sy(ry + rh), sx(vx + vw), sy(vy + vh), color_hex="#64748B", width_pt=0.85, dash="sysDash", name=f"Inset Link Bot: {label}")
    count += 2

    # White magnifier background
    _add_rect(slide, sx(vx), sy(vy), sw(vw), sw(vh), fill_hex="#FFFFFF", stroke_hex=border, width_pt=1.4, name=f"Inset Frame Bg: {label}")
    count += 1

    # Effective capture window that maps cleanly into [vx, vx+vw] x [vy, vy+vh] at scale `zoom`
    cap_w = min(rw, vw / zoom) if vw / zoom < rw else vw / zoom
    cap_h = min(rh, vh / zoom) if vh / zoom < rh else vh / zoom
    cap_x = rx
    cap_y = ry

    def tx_pt(p: Point) -> Point:
        return (sx(vx + (p[0] - cap_x) * zoom), sy(vy + (p[1] - cap_y) * zoom))

    def emit_clipped_poly(poly: Polygon, *, mat_id: str | None = None, fill_hex: str | None = None, w_pt: float = sw_pt, dash: str | None = None, nm: str = ""):
        nonlocal count
        clipped = clip_polygon_to_rect(poly, cap_x, cap_y, cap_w, cap_h)
        if len(clipped) < 3:
            return
        _add_polygon(
            slide,
            [tx_pt(p) for p in clipped],
            mat_id=mat_id,
            fill_hex=fill_hex,
            pub_style=pub_style,
            stroke_hex=border,
            width_pt=w_pt,
            dash=dash,
            name=nm or f"Inset Vector: {label}",
        )
        count += 1

    # Mirror all structural nodes inside the magnifier via exact Sutherland-Hodgman vector clipping!
    for sn in structural_nodes:
        st = sn.get("type")
        if st == "layer":
            poly = rect_polygon(float(sn["x"]), float(sn["y"]), float(sn["w"]), float(sn["h"]))
            emit_clipped_poly(poly, mat_id=sn.get("mat", "n_drift"), nm=f"Inset Layer: {sn.get('name', '')}")
        elif st == "implant":
            poly = rounded_rect_polygon(float(sn["x"]), float(sn["y"]), float(sn["w"]), float(sn["h"]), float(sn.get("radius", 6)))
            dash = "dash" if pub_style in ("cad", "monochrome") else None
            emit_clipped_poly(poly, mat_id=sn.get("mat", "p_shield"), dash=dash, nm=f"Inset Implant: {sn.get('name', '')}")
        elif st == "trench":
            tp = compute_trench_parts(sn)
            if tp["outer"]:
                if tp["oxide"]:
                    emit_clipped_poly(tp["outer"], mat_id=sn.get("oxideMat", "oxide"), nm=f"Inset Trench Oxide: {sn.get('name', '')}")
                else:
                    emit_clipped_poly(tp["outer"], fill_hex="#FFFFFF", nm=f"Inset Trench Cavity: {sn.get('name', '')}")
            if tp.get("split"):
                sp = tp["split"]
                if sp["lower_poly"]:
                    emit_clipped_poly(sp["lower_poly"], mat_id=sn.get("lowerFillMat", "poly_p"))
                srx, sry, srw, srh = sp["sep_rect"]
                emit_clipped_poly(rect_polygon(srx, sry, srw, srh), mat_id=sn.get("oxideMat", "oxide"), w_pt=sw_pt * 0.8)
                urx, ury, urw, urh = sp["upper_rect"]
                emit_clipped_poly(rounded_rect_polygon(urx, ury, urw, urh, 2.0), mat_id=sn.get("fillMat", "poly_n"))
            elif tp["fill"]:
                emit_clipped_poly(tp["fill"], mat_id=sn.get("fillMat", "poly_n"))
        elif st == "branch":
            bp = build_branch_polygon(sn)
            emit_clipped_poly(bp, mat_id=sn.get("fillMat", "poly_n"), nm=f"Inset Branch: {sn.get('name', '')}")
        elif st == "path":
            pts = discretize_bezier_path(sn.get("anchors") or [], bool(sn.get("closed", True)))
            if sn.get("closed", True) and not sn.get("strokeOnly"):
                emit_clipped_poly(pts, mat_id=sn.get("mat", "oxide"))
            else:
                for chain in clip_polyline_to_rect(pts, cap_x, cap_y, cap_w, cap_h):
                    _add_polygon(slide, [tx_pt(p) for p in chain], closed=False, stroke_hex=border, width_pt=sw_pt + 0.5, name=f"Inset Curve: {sn.get('name', '')}")
                    count += 1

    # Crisp outer magnifier border overlay so clipped edges stay razor clean
    _add_rect(slide, sx(vx), sy(vy), sw(vw), sw(vh), fill_hex=None, stroke_hex=border, width_pt=1.6, name=f"Inset Frame Border: {label}")
    count += 1

    # Header pill badge
    pill_w = max(0.95, _estimate_pill_width(label, 8.0))
    pill_h = 0.22
    pill_x = sx(vx) + 0.06
    pill_y = sy(vy) - 0.11
    _add_rect(slide, pill_x, pill_y, pill_w, pill_h, rounded=True, radius_ratio=0.18, fill_hex=theme["title_color"], stroke_hex=None, width_pt=0, name=f"Inset Badge: {label}")
    _add_textbox(slide, pill_x, pill_y, pill_w, pill_h, label, font_name=font, font_pt=8.0, color="#FFFFFF", bold=True, name=f"Inset Badge Text: {label}")
    count += 2
    return count


def _render_node_to_slide(
    slide,
    node: dict[str, Any],
    structural_nodes: list[dict[str, Any]],
    pub_style: str,
    theme: dict[str, Any],
    sx,
    sy,
    sw,
    used_mats: list[str],
    break_ys: list[float],
) -> tuple[int, bool, bool]:
    """Render a single ProfileNode to native DrawingML shapes. Returns (shape_count, used_bezier, used_hatch)."""
    ntype = node.get("type")
    border = theme["border"]
    sw_pt = theme["stroke_pt"]
    font = theme["font"]
    node_name = node.get("name") or str(ntype)

    if ntype == "trench":
        return _render_trench(slide, node, pub_style, theme, sx, sy, sw, used_mats), False, pub_style in ("ieee", "monochrome")

    if ntype == "layer":
        mat = node.get("mat", "n_drift")
        _record_mat(used_mats, mat)
        lx, ly, lw, lh = float(node["x"]), float(node["y"]), float(node["w"]), float(node["h"])
        _, used_patt = _add_rect(
            slide, sx(lx), sy(ly), sw(lw), sw(lh),
            mat_id=mat, pub_style=pub_style, stroke_hex=border, width_pt=sw_pt,
            name=f"Layer: {node_name}",
        )
        count = 1
        lbl = str(node.get("label") or "").strip()
        spec = str(node.get("physicalSpec") or "").strip()
        # Avoid duplicating physicalSpec if already present in label
        if spec and spec.lower() not in lbl.lower():
            lbl = f"{lbl} ({spec})" if lbl else spec
        # Match CanvasNodes.vue: do not cram unreadable text into ultra-thin layers (< 14px)
        if lbl and lh >= 14:
            font_pt = 8.0 if lh < 24 else 9.2
            text_cy = ly + lh / 2.0
            # Avoid horizontal breakLine slicing across center
            for by in break_ys:
                if ly + 6 < by < ly + lh - 6 and abs(text_cy - by) < 16:
                    if (by - 10) - ly >= 16:
                        text_cy = ly + ((by - 10) - ly) / 2.0 + 1.0
                    elif (ly + lh) - (by + 10) >= 16:
                        text_cy = by + 10 + ((ly + lh) - (by + 10)) / 2.0
            # For tall background layers (e.g. N-Drift), nudge label down if a trench/implant sits over its center
            if lh >= 120:
                mid_x = lx + lw / 2.0
                occluded = False
                max_occ_y = text_cy
                for sn in structural_nodes:
                    if sn.get("id") == node.get("id"):
                        continue
                    if sn.get("type") in ("trench", "implant"):
                        sx0, sy0, sw0, sh0 = float(sn["x"]), float(sn["y"]), float(sn["w"]), float(sn["h"])
                        if sx0 - 20 <= mid_x <= sx0 + sw0 + 20 and sy0 - 10 <= text_cy <= sy0 + sh0 + 12:
                            occluded = True
                            max_occ_y = max(max_occ_y, sy0 + sh0)
                if occluded and (ly + lh) - max_occ_y >= 28:
                    text_cy = min(ly + lh - 18.0, max_occ_y + 22.0)
            count += _add_hatched_label(
                slide,
                sx(lx + lw / 2.0), sy(text_cy), sw(lw),
                lbl,
                font_name=font,
                font_pt=font_pt,
                color=_mat_text_hex(mat, pub_style),
                bold=True,
                with_halo=used_patt,
                name=f"Layer Label: {node_name}",
            )
        return count, False, used_patt

    if ntype == "implant":
        mat = node.get("mat", "p_shield")
        _record_mat(used_mats, mat)
        ix, iy, iw, ih = float(node["x"]), float(node["y"]), float(node["w"]), float(node["h"])
        rad = float(node.get("radius", 8.0))
        rad_ratio = min(0.5, rad / max(min(iw, ih), 1.0))
        dash = "dash" if pub_style in ("cad", "monochrome") else None
        _, used_patt = _add_rect(
            slide, sx(ix), sy(iy), sw(iw), sw(ih),
            rounded=True, radius_ratio=rad_ratio,
            mat_id=mat, pub_style=pub_style, stroke_hex=border, width_pt=sw_pt, dash=dash,
            name=f"Implant: {node_name}",
        )
        count = 1
        if node.get("label"):
            lbl_col = "#111827" if pub_style == "monochrome" else "#FFFFFF"
            count += _add_hatched_label(
                slide, sx(ix + iw / 2.0), sy(iy + ih / 2.0), sw(iw),
                str(node["label"]),
                font_name=font, font_pt=8.0, color=lbl_col, bold=True,
                with_halo=used_patt,
                name=f"Implant Label: {node_name}",
            )
        return count, False, used_patt

    if ntype == "branch":
        mat = node.get("fillMat", "poly_n")
        _record_mat(used_mats, mat)
        pts = [(sx(px), sy(py)) for px, py in build_branch_polygon(node)]
        _, used_patt = _add_polygon(
            slide, pts, mat_id=mat, pub_style=pub_style, stroke_hex=border, width_pt=sw_pt,
            name=f"Branch: {node_name}",
        )
        return 1, False, used_patt

    if ntype == "path":
        anchors = node.get("anchors") or []
        if len(anchors) < 2:
            return 0, False, False
        closed = bool(node.get("closed", True)) and not bool(node.get("strokeOnly", False))
        pts_raw = discretize_bezier_path(anchors, closed=bool(node.get("closed", True)), steps=12)
        pts = [(sx(px), sy(py)) for px, py in pts_raw]
        has_curve = any(a.get("inHandle") or a.get("outHandle") for a in anchors)
        mat = node.get("mat", "oxide")
        if closed:
            _record_mat(used_mats, mat)
        _, used_patt = _add_polygon(
            slide,
            pts,
            mat_id=mat if closed else None,
            pub_style=pub_style,
            stroke_hex=border,
            width_pt=sw_pt + (0.7 if not closed else 0.2),
            closed=closed,
            name=f"Path: {node_name}",
        )
        return 1, has_curve, used_patt

    if ntype == "arrowGroup":
        ax, ay, aw, ah = float(node["x"]), float(node["y"]), float(node["w"]), float(node["h"])
        cnt = max(1, int(node.get("count", 3)))
        count = 0
        for idx in range(cnt):
            px = ax + (idx * aw / (cnt - 1)) if cnt > 1 else ax + aw / 2.0
            _add_connector(
                slide, sx(px), sy(ay + 14), sx(px), sy(ay + ah),
                color_hex="#1F2937", width_pt=1.35, tail_arrow=True, arrow_size="sm",
                name=f"Arrow {idx + 1}: {node_name}",
            )
            count += 1
        lbl = str(node.get("label") or "").strip()
        if lbl:
            pw = max(sw(aw) + 0.4, _estimate_pill_width(lbl, 8.2))
            _add_textbox(
                slide, sx(ax + aw / 2.0) - pw / 2.0, sy(ay) - 0.08, pw, 0.22,
                lbl, font_name=font, font_pt=8.2, color="#1F2937", bold=True,
                name=f"Arrow Label: {node_name}",
            )
            count += 1
        return count, False, False

    if ntype == "callout":
        cx, cy = float(node["x"]), float(node["y"])
        tx, ty = float(node["tx"]), float(node["ty"])
        text = str(node.get("text") or "").strip()
        pill_w = _estimate_pill_width(text, 8.3)
        pill_h = 0.23
        # Smart elbow direction: if text box sits to the left of anchor, connect to right edge of pill!
        tx_in, ty_in = sx(tx), sy(ty)
        cx_in, cy_in = sx(cx), sy(cy)
        if tx_in + pill_w < cx_in:
            # Anchor is to the right of callout pill
            attach_x = tx_in + pill_w
            elbow_x = attach_x + 0.12
        else:
            # Anchor is to the left of callout pill (standard right-side callout)
            attach_x = tx_in
            elbow_x = attach_x - 0.12

        # Leader polyline (open editable freeform)
        _add_polygon(
            slide,
            [(cx_in, cy_in), (elbow_x, ty_in), (attach_x, ty_in)],
            closed=False, stroke_hex=border, width_pt=1.0,
            name=f"Callout Leader: {node_name}",
        )
        # Anchor dot
        dot_d = 0.075
        dot = slide.shapes.add_shape(MSO_SHAPE.OVAL, Inches(cx_in - dot_d / 2), Inches(cy_in - dot_d / 2), Inches(dot_d), Inches(dot_d))
        _clear_shadow(dot)
        dot.name = f"Callout Anchor: {node_name}"
        dot.fill.solid()
        dot.fill.fore_color.rgb = _rgb(theme["callout_dot"])
        dot.line.color.rgb = _rgb("#FFFFFF")
        dot.line.width = Pt(0.6)
        # Pill background + crisp text
        _add_rect(
            slide, tx_in, ty_in - pill_h / 2.0, pill_w, pill_h,
            rounded=True, radius_ratio=0.18,
            fill_hex="#FFFFFF", stroke_hex="#CBD5E1" if pub_style != "monochrome" else "#111827",
            width_pt=0.8, name=f"Callout Pill: {node_name}",
        )
        _add_textbox(
            slide, tx_in + 0.04, ty_in - pill_h / 2.0, pill_w - 0.08, pill_h,
            text, font_name=font, font_pt=8.3, color="#0F172A", bold=True, align=PP_ALIGN.LEFT,
            name=f"Callout Text: {node_name}",
        )
        return 4, False, False

    if ntype == "dimension":
        x1, y1 = float(node["x1"]), float(node["y1"])
        x2, y2 = float(node["x2"]), float(node["y2"])
        text = str(node.get("label") or "").strip()
        p1x, p1y, p2x, p2y = sx(x1), sy(y1), sx(x2), sy(y2)
        count = 0
        # Double-headed dimension connector
        _add_connector(
            slide, p1x, p1y, p2x, p2y,
            color_hex=border, width_pt=1.0, head_arrow=True, tail_arrow=True, arrow_size="sm",
            name=f"Dimension Line: {node_name}",
        )
        count += 1
        # Subtle perpendicular witness ticks at both ends
        dx, dy = p2x - p1x, p2y - p1y
        length = math.hypot(dx, dy)
        if length > 0.12:
            nx, ny = -dy / length * 0.055, dx / length * 0.055
            _add_connector(slide, p1x - nx, p1y - ny, p1x + nx, p1y + ny, color_hex=border, width_pt=0.75, name=f"Dim Tick 1: {node_name}")
            _add_connector(slide, p2x - nx, p2y - ny, p2x + nx, p2y + ny, color_hex=border, width_pt=0.75, name=f"Dim Tick 2: {node_name}")
            count += 2
        if text:
            mx, my = (p1x + p2x) / 2.0, (p1y + p2y) / 2.0
            pill_w = _estimate_pill_width(text, 8.2)
            pill_h = 0.20
            _add_rect(
                slide, mx - pill_w / 2.0, my - pill_h / 2.0, pill_w, pill_h,
                rounded=True, radius_ratio=0.16, fill_hex="#FFFFFF", stroke_hex=None, width_pt=0,
                name=f"Dim Mask: {node_name}",
            )
            _add_textbox(
                slide, mx - pill_w / 2.0, my - pill_h / 2.0, pill_w, pill_h,
                text, font_name=font, font_pt=8.2, color="#0F172A", bold=True,
                name=f"Dim Text: {node_name}",
            )
            count += 2
        return count, False, False

    if ntype == "breakLine":
        pts = [(sx(px), sy(py)) for px, py in build_break_line_points(node)]
        # White mask band underneath + crisp zigzag line on top
        _add_polygon(slide, pts, closed=False, stroke_hex="#FFFFFF", width_pt=4.5, name=f"Break Mask: {node_name}")
        _add_polygon(slide, pts, closed=False, stroke_hex=border, width_pt=1.2, name=f"Break Line: {node_name}")
        return 2, False, False

    if ntype == "sectionLine":
        x1, y1 = float(node["x1"]), float(node["y1"])
        x2, y2 = float(node["x2"]), float(node["y2"])
        p1x, p1y, p2x, p2y = sx(x1), sy(y1), sx(x2), sy(y2)
        kind = node.get("kind", "section")
        col = "#0F172A" if kind == "section" else "#475569"
        w_pt = 1.4 if kind == "section" else 0.95
        count = 0
        _add_connector(slide, p1x, p1y, p2x, p2y, color_hex=col, width_pt=w_pt, dash="sysDashDot", name=f"Section Line: {node_name}")
        count += 1
        is_vertical = abs(x2 - x1) < abs(y2 - y1)
        if kind == "section":
            cap = 0.08
            if is_vertical:
                _add_connector(slide, p1x - cap, p1y, p1x + cap, p1y, color_hex="#0F172A", width_pt=1.8, name=f"Section Cap 1: {node_name}")
                _add_connector(slide, p2x - cap, p2y, p2x + cap, p2y, color_hex="#0F172A", width_pt=1.8, name=f"Section Cap 2: {node_name}")
            else:
                _add_connector(slide, p1x, p1y - cap, p1x, p1y + cap, color_hex="#0F172A", width_pt=1.8, name=f"Section Cap 1: {node_name}")
                _add_connector(slide, p2x, p2y - cap, p2x, p2y + cap, color_hex="#0F172A", width_pt=1.8, name=f"Section Cap 2: {node_name}")
            count += 2
        raw_lbl = str(node.get("label") or "A–A'")
        parts = re.split(r"[–—-]", raw_lbl)
        l1 = parts[0].strip() if parts else "A"
        l2 = parts[1].strip() if len(parts) > 1 else f"{l1}'"
        if is_vertical:
            _add_textbox(slide, p1x - 0.18, p1y - 0.22, 0.36, 0.20, l1, font_name=font, font_pt=8.5, color=col, bold=True, name=f"Section Label 1: {l1}")
            _add_textbox(slide, p2x - 0.18, p2y + 0.02, 0.36, 0.20, l2, font_name=font, font_pt=8.5, color=col, bold=True, name=f"Section Label 2: {l2}")
        else:
            _add_textbox(slide, p1x - 0.34, p1y - 0.10, 0.30, 0.20, l1, font_name=font, font_pt=8.8, color=col, bold=True, align=PP_ALIGN.RIGHT, name=f"Section Label 1: {l1}")
            _add_textbox(slide, p2x + 0.04, p2y - 0.10, 0.30, 0.20, l2, font_name=font, font_pt=8.8, color=col, bold=True, align=PP_ALIGN.LEFT, name=f"Section Label 2: {l2}")
        count += 2
        return count, False, False

    if ntype == "insetZoom":
        cnt = _render_inset_zoom(slide, node, structural_nodes, pub_style, theme, sx, sy, sw)
        return cnt, False, False

    return 0, False, False


def _render_legend_sidebar(
    slide,
    used_mats: list[str],
    pub_style: str,
    theme: dict[str, Any],
    slide_idx: int,
    slide_total: int,
    scale_mode: str,
) -> int:
    """Render structured right-hand Material Legend & Drawing Info card."""
    card_x, card_y, card_w, card_h = 10.78, 0.92, 2.12, 6.12
    font = theme["font"]
    count = 0

    # Card container
    _add_rect(
        slide, card_x, card_y, card_w, card_h,
        rounded=(pub_style == "corporate"), radius_ratio=0.03 if pub_style == "corporate" else None,
        fill_hex=theme["card_bg"], stroke_hex=theme["card_border"], width_pt=0.9,
        name="Sidebar: Material Legend Card",
    )
    count += 1

    # Legend Title (keeps exact 'Material Legend' string for contract compatibility)
    _add_textbox(
        slide, card_x + 0.12, card_y + 0.10, card_w - 0.24, 0.26,
        "Material Legend", font_name=font, font_pt=10.0, color=theme["title_color"], bold=True, align=PP_ALIGN.LEFT,
        name="Sidebar: Legend Title",
    )
    _add_connector(slide, card_x + 0.12, card_y + 0.38, card_x + card_w - 0.12, card_y + 0.38, color_hex=theme["accent"], width_pt=1.2, name="Sidebar: Legend Rule")
    count += 2

    # Adaptive row spacing so up to 17 materials fit cleanly above the metadata footer
    list_top = card_y + 0.48
    list_avail_h = card_h - 1.38
    n_mats = min(len(used_mats), 17)
    row_h = min(0.32, list_avail_h / max(n_mats, 1))
    swatch_h = min(0.16, row_h * 0.58)

    for idx, mat in enumerate(used_mats[:17]):
        _, m = _resolve_mat(mat)
        ry = list_top + idx * row_h
        _add_rect(
            slide, card_x + 0.14, ry + (row_h - swatch_h) / 2.0, 0.26, swatch_h,
            rounded=(pub_style == "corporate"), radius_ratio=0.14 if pub_style == "corporate" else None,
            mat_id=mat, pub_style=pub_style, stroke_hex=theme["border"], width_pt=0.75,
            name=f"Legend Swatch: {m['name']}",
        )
        _add_textbox(
            slide, card_x + 0.46, ry, card_w - 0.54, row_h,
            m["name"], font_name=font, font_pt=8.2 if n_mats > 12 else 8.6,
            color=theme["title_color"], bold=False, align=PP_ALIGN.LEFT,
            name=f"Legend Label: {m['name']}",
        )
        count += 2

    # Bottom Metadata block inside sidebar
    meta_y = card_y + card_h - 0.80
    _add_connector(slide, card_x + 0.12, meta_y, card_x + card_w - 0.12, meta_y, color_hex=theme["card_border"], width_pt=0.75, name="Sidebar: Meta Divider")
    scale_label = "Not to Scale (示意)" if scale_mode != "calibrated" else "Calibrated Scale"
    _add_textbox(
        slide, card_x + 0.12, meta_y + 0.08, card_w - 0.24, 0.20,
        f"Style: {theme['label'].split(' ')[0]}", font_name=font, font_pt=7.8, color=theme["muted_color"], bold=True, align=PP_ALIGN.LEFT,
        name="Sidebar: Style Meta",
    )
    _add_textbox(
        slide, card_x + 0.12, meta_y + 0.28, card_w - 0.24, 0.20,
        f"Scale: {scale_label}", font_name=font, font_pt=7.6, color=theme["muted_color"], bold=False, align=PP_ALIGN.LEFT,
        name="Sidebar: Scale Meta",
    )
    _add_textbox(
        slide, card_x + 0.12, meta_y + 0.48, card_w - 0.24, 0.20,
        f"Artboard {slide_idx} of {slide_total}", font_name=font, font_pt=7.6, color=theme["muted_color"], bold=False, align=PP_ALIGN.LEFT,
        name="Sidebar: Artboard Counter",
    )
    count += 4
    return count


def _render_artboard_slide(
    slide,
    doc: dict[str, Any],
    ab: dict[str, Any],
    pub_style: str,
    nodes: dict[str, Any],
    slide_idx: int,
    slide_total: int,
) -> tuple[int, bool, bool]:
    theme = STYLE_THEMES.get(pub_style, STYLE_THEMES["corporate"])
    font = theme["font"]
    shapes_added = 0

    # Clean slide background
    bg = slide.background
    bg.fill.solid()
    bg.fill.fore_color.rgb = _rgb(theme["slide_bg"])

    # Top accent bar
    _add_rect(slide, 0.0, 0.0, 13.333, 0.055, fill_hex=theme["accent"], stroke_hex=None, width_pt=0, name="Slide Accent Bar")
    shapes_added += 1

    # Header 2-line hierarchy (strictly bounded to w=8.85" so it NEVER collides with right-side badge!)
    ab_name = str(ab.get("name") or "Artboard")
    doc_name = str(doc.get("name") or "Semiconductor Profile")
    subtitle_parts = [doc_name]
    if ab.get("subtitle"):
        subtitle_parts.append(str(ab["subtitle"]))
    subtitle_line = "  |  ".join(subtitle_parts)

    _add_textbox(
        slide, 0.44, 0.13, 8.85, 0.34,
        ab_name, font_name=font, font_pt=15.0, color=theme["title_color"], bold=True, align=PP_ALIGN.LEFT,
        name="Slide Title",
    )
    _add_textbox(
        slide, 0.44, 0.47, 8.85, 0.26,
        subtitle_line, font_name=font, font_pt=9.0, color=theme["muted_color"], bold=False, align=PP_ALIGN.LEFT,
        name="Slide Subtitle",
    )
    shapes_added += 2

    # Right-side Non-Uniform Scale Badge
    scale_mode = str(ab.get("scaleMode") or "schematic")
    if scale_mode == "engineering_schematic" or ab.get("styleOverrides", {}).get("nonUniformHint"):
        badge_fill = "#FEF3C7" if pub_style != "monochrome" else "#F3F4F6"
        badge_stroke = "#D97706" if pub_style != "monochrome" else "#111827"
        badge_text = "#92400E" if pub_style != "monochrome" else "#111827"
        _add_rect(
            slide, 9.52, 0.20, 3.38, 0.34,
            rounded=True, radius_ratio=0.22, fill_hex=badge_fill, stroke_hex=badge_stroke, width_pt=1.0,
            name="Scale Warning Badge",
        )
        _add_textbox(
            slide, 9.56, 0.20, 3.30, 0.34,
            "非等比例工程示意 (Not to Scale)", font_name=font, font_pt=8.8, color=badge_text, bold=True,
            name="Scale Warning Text",
        )
        shapes_added += 2

    # Subtle header divider
    _add_connector(slide, 0.44, 0.78, 12.90, 0.78, color_hex=theme["card_border"], width_pt=0.75, name="Header Divider")
    shapes_added += 1

    # Main drawing viewport: x=0.44..10.58 (w=10.14"), y=0.92..7.04 (h=6.12")
    vp_x, vp_y, vp_w, vp_h = 0.44, 0.92, 10.14, 6.12
    ab_w = max(float(ab.get("width", 840)), 100.0)
    ab_h = max(float(ab.get("height", 520)), 100.0)
    scale = min(vp_w / ab_w, vp_h / ab_h)
    draw_w = ab_w * scale
    draw_h = ab_h * scale
    ox = vp_x + (vp_w - draw_w) / 2.0
    oy = vp_y + (vp_h - draw_h) / 2.0

    sx = lambda px: ox + float(px) * scale
    sy = lambda py: oy + float(py) * scale
    sw = lambda pw: max(float(pw) * scale, 0.02)

    # Drawing paper frame
    _add_rect(
        slide, ox, oy, draw_w, draw_h,
        fill_hex=theme["paper_bg"], stroke_hex=theme["paper_border"],
        width_pt=1.35 if pub_style == "cad" else 0.9,
        name="Artboard Paper Frame",
    )
    shapes_added += 1
    if pub_style == "cad":
        # Double-line engineering blueprint inner border
        _add_rect(
            slide, ox + 0.05, oy + 0.05, draw_w - 0.10, draw_h - 0.10,
            fill_hex=None, stroke_hex="#94A3B8", width_pt=0.5,
            name="CAD Inner Drafting Border",
        )
        shapes_added += 1

    # Gather visible nodes & pre-compute horizontal breakLine Y coordinates for smart label placement
    visible_nodes: list[dict[str, Any]] = []
    for nid in ab.get("nodeIds") or []:
        n = nodes.get(nid)
        if n and n.get("visible") is not False:
            visible_nodes.append(n)

    structural_nodes = [n for n in visible_nodes if n.get("type") not in ("insetZoom", "group")]
    break_ys = [
        (float(n["y1"]) + float(n["y2"])) / 2.0
        for n in visible_nodes
        if n.get("type") == "breakLine" and n.get("orientation", "horizontal") == "horizontal"
    ]

    used_mats: list[str] = []
    used_bezier = False
    used_hatch = False
    for node in visible_nodes:
        cnt, bez, hat = _render_node_to_slide(
            slide, node, structural_nodes, pub_style, theme, sx, sy, sw, used_mats, break_ys,
        )
        shapes_added += cnt
        used_bezier = used_bezier or bez
        used_hatch = used_hatch or hat

    # Right sidebar Material Legend + metadata
    shapes_added += _render_legend_sidebar(slide, used_mats, pub_style, theme, slide_idx, slide_total, scale_mode)

    # Subtle slide footer
    _add_textbox(
        slide, 0.44, 7.12, 7.5, 0.24,
        "Semiconductor Profile Studio  ·  Native Editable DrawingML",
        font_name=font, font_pt=7.5, color=theme["muted_color"], bold=False, align=PP_ALIGN.LEFT,
        name="Footer Left",
    )
    _add_textbox(
        slide, 8.4, 7.12, 4.50, 0.24,
        f"{theme['label']}  ·  Slide {slide_idx} / {slide_total}",
        font_name=font, font_pt=7.5, color=theme["muted_color"], bold=False, align=PP_ALIGN.RIGHT,
        name="Footer Right",
    )
    shapes_added += 2
    return shapes_added, used_bezier, used_hatch


def export_document_to_pptx(doc: dict[str, Any], artboard_ids: list[str] | None = None) -> tuple[bytes, dict[str, Any]]:
    """Export ProfileDocument to native editable DrawingML .pptx bytes + export metadata."""
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    pub_style = str(doc.get("pubStyle") or "corporate")
    if pub_style not in STYLE_THEMES:
        pub_style = "corporate"
    nodes = doc.get("nodes") or {}
    artboards = doc.get("artboards") or []
    if artboard_ids:
        target_set = set(artboard_ids)
        artboards = [a for a in artboards if a.get("id") in target_set]
    if not artboards:
        raise ValueError("找不到可匯出的畫板")

    total_shapes = 0
    used_bezier = False
    used_hatch = False
    total_slides = len(artboards)
    for idx, ab in enumerate(artboards, start=1):
        cnt, bez, hat = _render_artboard_slide(
            prs.slides.add_slide(prs.slide_layouts[6]), doc, ab, pub_style, nodes, idx, total_slides,
        )
        total_shapes += cnt
        used_bezier = used_bezier or bez
        used_hatch = used_hatch or hat

    limitations: list[str] = []
    if used_bezier:
        limitations.append("自由 Bézier 曲線節點已以高密度平滑採樣轉換為可編輯 DrawingML 向量路徑")
    if used_hatch:
        limitations.append("SVG Hatch 紋理已轉換為原生 PowerPoint DrawingML Pattern Fill（部分舊版檢視器細節密度可能略有差異）")

    buf = io.BytesIO()
    prs.save(buf)
    return buf.getvalue(), {
        "slideCount": total_slides,
        "shapeCount": total_shapes,
        "pubStyle": pub_style,
        "limitations": limitations,
    }
