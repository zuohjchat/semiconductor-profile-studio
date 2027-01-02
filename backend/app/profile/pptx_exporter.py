"""Publish Profile Studio artboards as native editable DrawingML slides."""
from __future__ import annotations

import io
from typing import Any

from pptx import Presentation
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches

from .pptx_drawingml import _add_connector, _add_rect, _add_textbox, _rgb
from .pptx_materials import STYLE_THEMES, _resolve_mat
from .pptx_nodes import _render_node_to_slide


def _render_legend_sidebar(
    slide,
    used_mats: list[str],
    pub_style: str,
    theme: dict[str, Any],
    slide_idx: int,
    slide_total: int,
    calibrated: bool,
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

    # Leave one compact row for the omission notice when the legend is full.
    list_top = card_y + 0.48
    list_avail_h = card_h - 1.38
    visible_mats = used_mats[:17]
    n_mats = len(visible_mats)
    omitted = len(used_mats) - n_mats
    rows = n_mats + int(omitted > 0)
    row_h = min(0.32, list_avail_h / max(rows, 1))
    swatch_h = min(0.16, row_h * 0.58)

    for idx, mat in enumerate(visible_mats):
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

    if omitted:
        _add_textbox(
            slide, card_x + 0.14, list_top + n_mats * row_h, card_w - 0.28, row_h,
            f"+{omitted} not listed (圖例省略)", font_name=font, font_pt=8.2,
            color=theme["title_color"], bold=True, align=PP_ALIGN.LEFT,
            name="Sidebar: Legend Overflow",
        )
        count += 1

    # Bottom Metadata block inside sidebar
    meta_y = card_y + card_h - 0.80
    _add_connector(slide, card_x + 0.12, meta_y, card_x + card_w - 0.12, meta_y, color_hex=theme["card_border"], width_pt=0.75, name="Sidebar: Meta Divider")
    scale_label = "Calibrated Scale" if calibrated else "Not to Scale (示意)"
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


def _render_slide_header(slide, doc, ab, pub_style, theme, non_uniform: bool) -> int:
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
    if non_uniform:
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
    return shapes_added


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

    scale_mode = str(ab.get("scaleMode") or "schematic")
    non_uniform = scale_mode == "engineering_schematic" or bool((ab.get("styleOverrides") or {}).get("nonUniformHint"))
    calibrated = scale_mode == "calibrated" and not non_uniform
    shapes_added = _render_slide_header(slide, doc, ab, pub_style, theme, non_uniform)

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

    # Gather visible nodes & respect hidden DimensionGroups (3.2b)
    hidden_dim_groups = {
        g.get("id") for g in (doc.get("dimensionGroups") or [])
        if isinstance(g, dict) and g.get("visible") is False
    }
    visible_nodes: list[dict[str, Any]] = []
    for nid in ab.get("nodeIds") or []:
        n = nodes.get(nid)
        if not n or n.get("visible") is False:
            continue
        if n.get("type") == "dimension" and n.get("dimGroupId") in hidden_dim_groups:
            continue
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
    shapes_added += _render_legend_sidebar(slide, used_mats, pub_style, theme, slide_idx, slide_total, calibrated)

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
