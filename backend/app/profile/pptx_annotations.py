"""Native DrawingML renderers for process and engineering annotations."""
from __future__ import annotations

import math
import re

from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt

from .pptx_drawingml import (
    _add_connector, _add_polygon, _add_rect, _add_textbox, _clear_shadow, _estimate_pill_width, _rgb,
)
from .pptx_geometry import build_break_line_points


def _render_arrows(slide, node, sx, sy, sw, font, node_name) -> tuple[int, bool, bool]:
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


def _render_callout(slide, node, pub_style, theme, sx, sy, border, font, node_name) -> tuple[int, bool, bool]:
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


def _render_dimension(slide, node, sx, sy, border, font, node_name) -> tuple[int, bool, bool]:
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
        lx = sx(float(node["labelX"])) if isinstance(node.get("labelX"), (int, float)) else mx
        ly = sy(float(node["labelY"])) if isinstance(node.get("labelY"), (int, float)) else my
        if math.hypot(lx - mx, ly - my) > 0.14:
            _add_connector(
                slide, mx, my, lx, ly,
                color_hex=border, width_pt=0.65, dash="sysDot",
                name=f"Dim Leader: {node_name}",
            )
            count += 1
        pill_w = _estimate_pill_width(text, 8.2)
        pill_h = 0.20
        _add_rect(
            slide, lx - pill_w / 2.0, ly - pill_h / 2.0, pill_w, pill_h,
            rounded=True, radius_ratio=0.16, fill_hex="#FFFFFF", stroke_hex="#CBD5E1", width_pt=0.6,
            name=f"Dim Mask: {node_name}",
        )
        _add_textbox(
            slide, lx - pill_w / 2.0, ly - pill_h / 2.0, pill_w, pill_h,
            text, font_name=font, font_pt=8.2, color="#0F172A", bold=True,
            name=f"Dim Text: {node_name}",
        )
        count += 2
    return count, False, False


def _render_break_line(slide, node, sx, sy, border, node_name) -> tuple[int, bool, bool]:
    pts = [(sx(px), sy(py)) for px, py in build_break_line_points(node)]
    # White mask band underneath + crisp zigzag line on top
    _add_polygon(slide, pts, closed=False, stroke_hex="#FFFFFF", width_pt=4.5, name=f"Break Mask: {node_name}")
    _add_polygon(slide, pts, closed=False, stroke_hex=border, width_pt=1.2, name=f"Break Line: {node_name}")
    return 2, False, False


def _render_section_line(slide, node, sx, sy, font, node_name) -> tuple[int, bool, bool]:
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
