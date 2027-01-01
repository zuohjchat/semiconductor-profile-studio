"""Native DrawingML primitives, rich text, and material fills."""
from __future__ import annotations

import re
from typing import Any

from lxml import etree
from pptx.dml.color import RGBColor
from pptx.enum.dml import MSO_LINE_DASH_STYLE
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt

from .pptx_geometry import Point
from .pptx_materials import HATCH_TO_OOXML, _mat_fill_hex, _resolve_mat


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
