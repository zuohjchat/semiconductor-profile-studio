"""Render ProfileDocument nodes to native DrawingML in paint order."""
from __future__ import annotations

from typing import Any

from .pptx_annotations import _render_arrows, _render_break_line, _render_callout, _render_dimension, _render_section_line
from .pptx_drawingml import _add_hatched_label, _add_polygon, _add_rect, _add_textbox, _record_mat
from .pptx_geometry import Polygon, build_branch_polygon, compute_trench_parts, discretize_bezier_path
from .pptx_inset import _render_inset_zoom
from .pptx_materials import HATCH_TO_OOXML, _mat_text_hex, _resolve_mat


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


def _render_layer(slide, node, structural_nodes, pub_style, sx, sy, sw, used_mats, break_ys, border, sw_pt, font, node_name) -> tuple[int, bool, bool]:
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


def _render_implant(slide, node, pub_style, sx, sy, sw, used_mats, border, sw_pt, font, node_name) -> tuple[int, bool, bool]:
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


def _render_branch(slide, node, pub_style, sx, sy, used_mats, border, sw_pt, node_name) -> tuple[int, bool, bool]:
    mat = node.get("fillMat", "poly_n")
    _record_mat(used_mats, mat)
    pts = [(sx(px), sy(py)) for px, py in build_branch_polygon(node)]
    _, used_patt = _add_polygon(
        slide, pts, mat_id=mat, pub_style=pub_style, stroke_hex=border, width_pt=sw_pt,
        name=f"Branch: {node_name}",
    )
    return 1, False, used_patt


def _render_path(slide, node, pub_style, sx, sy, used_mats, border, sw_pt, node_name) -> tuple[int, bool, bool]:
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
        return _render_layer(slide, node, structural_nodes, pub_style, sx, sy, sw, used_mats, break_ys, border, sw_pt, font, node_name)

    if ntype == "implant":
        return _render_implant(slide, node, pub_style, sx, sy, sw, used_mats, border, sw_pt, font, node_name)

    if ntype == "branch":
        return _render_branch(slide, node, pub_style, sx, sy, used_mats, border, sw_pt, node_name)

    if ntype == "path":
        return _render_path(slide, node, pub_style, sx, sy, used_mats, border, sw_pt, node_name)

    if ntype == "arrowGroup":
        return _render_arrows(slide, node, sx, sy, sw, font, node_name)

    if ntype == "callout":
        return _render_callout(slide, node, pub_style, theme, sx, sy, border, font, node_name)

    if ntype == "dimension":
        return _render_dimension(slide, node, sx, sy, border, font, node_name)

    if ntype == "breakLine":
        return _render_break_line(slide, node, sx, sy, border, node_name)

    if ntype == "sectionLine":
        return _render_section_line(slide, node, sx, sy, font, node_name)

    if ntype == "insetZoom":
        cnt = _render_inset_zoom(slide, node, structural_nodes, pub_style, theme, sx, sy, sw)
        return cnt, False, False

    return 0, False, False
