"""Render a detail view using clipped native vectors."""
from __future__ import annotations

from typing import Any

from .pptx_drawingml import _add_connector, _add_polygon, _add_rect, _add_textbox, _estimate_pill_width
from .pptx_geometry import (
    Point, Polygon, build_branch_polygon, clip_polygon_to_rect, clip_polyline_to_rect,
    compute_trench_parts, discretize_bezier_path, rect_polygon, rounded_rect_polygon,
)


def _render_inset_frame(slide, source_box, view_box, label, theme, sx, sy, sw) -> int:
    rx, ry, rw, rh = source_box
    vx, vy, vw, vh = view_box
    border = theme["border"]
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
    count = _render_inset_frame(slide, (rx, ry, rw, rh), (vx, vy, vw, vh), label, theme, sx, sy, sw)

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
