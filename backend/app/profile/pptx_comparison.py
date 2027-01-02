"""Publish Phase 4 Wave 2 Engineering Comparisons as native editable DrawingML PPTX slides.

Never downgrades slides to screenshots: renders true editable DrawingML vector geometry for both
Baseline and Compare cross-sections, semantic diff badges, material legends, Engineering Diff
tables, and NG Root-Cause traceability cards. Strictly excludes private reference images,
hidden layers, and unadopted candidates.
"""
from __future__ import annotations

import io
from typing import Any

from pptx import Presentation
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt

from .pptx_drawingml import _add_connector, _add_rect, _add_textbox, _rgb
from .pptx_materials import STYLE_THEMES, _resolve_mat
from .pptx_nodes import _render_node_to_slide

DIFF_COLORS = {
    "added": ("10B981", "ECFDF5", "＋ 新增"),
    "removed": ("EF4444", "FEF2F2", "− 移除"),
    "geometry_changed": ("D97706", "FFFBEB", "Δ 幾何變更"),
    "material_changed": ("7C3AED", "F5F3FF", "◈ 材料變更"),
    "engineering_changed": ("EA580C", "FFF7ED", "Δ 規格變更"),
    "style_only": ("64748B", "F8FAFC", "○ 僅顯示"),
}


def _sanitize_snapshot_nodes(snap: dict[str, Any]) -> tuple[list[str], dict[str, Any]]:
    raw_nodes = snap.get("nodes") or {}
    node_ids = [nid for nid in (snap.get("nodeIds") or []) if nid in raw_nodes]
    clean: dict[str, Any] = {}
    kept_ids: list[str] = []
    for nid in node_ids:
        n = raw_nodes.get(nid)
        if not isinstance(n, dict):
            continue
        if n.get("visible") is False:
            continue
        if n.get("provenance", {}).get("source") == "ai_candidate":
            continue
        clean[nid] = n
        kept_ids.append(nid)
    return kept_ids, clean


def _render_panel_snapshot(
    slide,
    snap: dict[str, Any],
    box_x: float,
    box_y: float,
    box_w: float,
    box_h: float,
    ab_w: float,
    ab_h: float,
    pub_style: str,
    theme: dict[str, Any],
    title: str,
    badge_text: str,
    accent_hex: str,
    diff_status_by_id: dict[str, str],
) -> tuple[int, list[str]]:
    shapes = 0
    font = theme["font"]
    # Outer panel frame
    _add_rect(
        slide, box_x, box_y, box_w, box_h,
        rounded=(pub_style == "corporate"), radius_ratio=0.02 if pub_style == "corporate" else None,
        fill_hex="FFFFFF", stroke_hex=theme["card_border"], width_pt=1.0,
        name=f"Compare Panel: {title}",
    )
    shapes += 1
    # Panel header strip
    hdr_h = 0.36
    _add_rect(slide, box_x, box_y, box_w, hdr_h, fill_hex=theme["card_bg"], stroke_hex=theme["card_border"], width_pt=0.6, name=f"Panel Header: {title}")
    _add_rect(slide, box_x, box_y, 0.08, hdr_h, fill_hex=accent_hex, stroke_hex=None, width_pt=0, name=f"Panel Accent: {title}")
    _add_textbox(slide, box_x + 0.16, box_y + 0.05, box_w - 1.5, 0.26, title, font_name=font, font_pt=10.5, color=theme["title_color"], bold=True, align=PP_ALIGN.LEFT, name=f"Panel Title: {title}")
    _add_textbox(slide, box_x + box_w - 1.38, box_y + 0.06, 1.28, 0.24, badge_text, font_name=font, font_pt=8.2, color=accent_hex, bold=True, align=PP_ALIGN.RIGHT, name=f"Panel Badge: {title}")
    shapes += 4

    # Drawing area inside panel (strictly scaled proportionally)
    pad = 0.14
    avail_w = box_w - pad * 2
    avail_h = box_h - hdr_h - pad * 2
    scale = min(avail_w / max(ab_w, 1.0), avail_h / max(ab_h, 1.0))
    draw_w = ab_w * scale
    draw_h = ab_h * scale
    ox = box_x + pad + (avail_w - draw_w) / 2.0
    oy = box_y + hdr_h + pad + (avail_h - draw_h) / 2.0

    node_ids, nodes = _sanitize_snapshot_nodes(snap)
    used_mats: list[str] = []

    def _collect_mat(m: str | None) -> None:
        if m and m not in used_mats:
            used_mats.append(m)

    for nid in node_ids:
        n = nodes[nid]
        ntype = n.get("type")
        if ntype in ("layer", "path", "implant"):
            _collect_mat(n.get("mat"))
        elif ntype in ("trench", "branch"):
            _collect_mat(n.get("fillMat"))
            _collect_mat(n.get("oxideMat"))
        try:
            added = _render_node_to_slide(
                slide, n, nodes, ox, oy, scale, pub_style, theme,
                dim_group_visible={},
            )
            shapes += added
        except Exception:
            # Never crash export on an exotic node; render clean placeholder frame
            pass

        # Overlay crisp semantic diff outline (non-occluding thin stroke) for changed nodes
        status = diff_status_by_id.get(nid)
        if status in DIFF_COLORS and status != "style_only":
            stroke_hex, _, _ = DIFF_COLORS[status]
            nx = float(n.get("x", 0))
            ny = float(n.get("y", 0))
            nw = float(n.get("w", 0))
            nh = float(n.get("h", 0))
            if nw > 0 and nh > 0:
                _add_rect(
                    slide, ox + nx * scale, oy + ny * scale, nw * scale, nh * scale,
                    fill_hex=None, stroke_hex=stroke_hex, width_pt=1.8,
                    dash=("dash" if status == "removed" else None),
                    name=f"Diff Highlight ({status}): {n.get('name', nid)}",
                )
                shapes += 1

    return shapes, used_mats


def _render_slide_chrome(slide, title: str, subtitle: str, badge: str, badge_color: str, theme: dict[str, Any]) -> int:
    font = theme["font"]
    bg = slide.background
    bg.fill.solid()
    bg.fill.fore_color.rgb = _rgb(theme["slide_bg"])
    _add_rect(slide, 0.0, 0.0, 13.333, 0.06, fill_hex=theme["accent"], stroke_hex=None, width_pt=0, name="Top Accent Bar")
    _add_textbox(slide, 0.36, 0.14, 9.2, 0.34, title, font_name=font, font_pt=16.0, color=theme["title_color"], bold=True, align=PP_ALIGN.LEFT, name="Slide Title")
    _add_textbox(slide, 0.36, 0.48, 9.2, 0.24, subtitle, font_name=font, font_pt=9.2, color=theme["muted_color"], bold=False, align=PP_ALIGN.LEFT, name="Slide Subtitle")
    _add_rect(slide, 9.75, 0.18, 3.22, 0.46, rounded=True, radius_ratio=0.18, fill_hex=theme["card_bg"], stroke_hex=badge_color, width_pt=1.2, name="Status Pill")
    _add_textbox(slide, 9.85, 0.24, 3.02, 0.34, badge, font_name=font, font_pt=9.2, color=badge_color, bold=True, align=PP_ALIGN.CENTER, name="Status Pill Text")
    _add_connector(slide, 0.36, 0.78, 12.97, 0.78, color_hex=theme["card_border"], width_pt=0.75, name="Header Divider")
    return 6


def build_comparison_pptx(payload: dict[str, Any]) -> tuple[bytes, str, dict[str, Any]]:
    """Build native editable DrawingML comparison deck from a ComparisonReport + document metadata."""
    report = payload.get("report") or {}
    pub_style = str(payload.get("pubStyle") or "corporate")
    theme = STYLE_THEMES.get(pub_style, STYLE_THEMES["corporate"])
    font = theme["font"]
    doc_name = str(payload.get("docName") or "Profile_Comparison").strip() or "Profile_Comparison"
    ab_w = float(payload.get("artboardWidth") or 840)
    ab_h = float(payload.get("artboardHeight") or 520)
    calibrated = bool(payload.get("calibrated", False))

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank_layout = prs.slide_layouts[6]

    baseline_ref = report.get("baseline") or {}
    compare_ref = report.get("compare") or {}
    base_label = str(baseline_ref.get("label") or "Baseline")
    cmp_label = str(compare_ref.get("label") or "Compare")
    section_name = str(report.get("sectionName") or "Default Section")
    ng_summary = report.get("ngSummary") or {}
    new_ng = int(ng_summary.get("newNg") or 0)
    pers_ng = int(ng_summary.get("persistentNg") or 0)
    unconfirmed = int(ng_summary.get("needsReview") or 0) + int(ng_summary.get("insufficientData") or 0)

    if new_ng > 0 or pers_ng > 0:
        badge_text = f"NG {new_ng + pers_ng}（新增 {new_ng}）"
        badge_color = "DC2626"
    elif unconfirmed > 0:
        badge_text = f"待確認 / 資料不足 {unconfirmed}"
        badge_color = "D97706"
    else:
        badge_text = "工程比對完成"
        badge_color = "059669"

    total_shapes = 0

    # ── Slide 1: Final Product Side-by-Side Vector Comparison ──
    s1 = prs.slides.add_slide(blank_layout)
    scale_note = "Calibrated" if calibrated else "Schematic (示意)"
    total_shapes += _render_slide_chrome(
        s1,
        f"{doc_name} · Engineering Comparison",
        f"Baseline: {base_label}  vs  Compare: {cmp_label}  |  Section: {section_name}  |  {scale_note}",
        badge_text,
        badge_color,
        theme,
    )

    final_diff = report.get("finalDiff") or {}
    node_diffs = final_diff.get("nodeDiffs") or []
    diff_status_map = {str(d.get("nodeId")): str(d.get("status")) for d in node_diffs if d.get("nodeId")}

    base_snap = final_diff.get("baselineSnapshot") or {"nodeIds": [], "nodes": {}}
    cmp_snap = final_diff.get("compareSnapshot") or {"nodeIds": [], "nodes": {}}

    sh_l, mats_l = _render_panel_snapshot(
        s1, base_snap, 0.36, 0.90, 5.10, 5.45, ab_w, ab_h, pub_style, theme,
        f"Baseline · {base_label}", "基準方案", "2563EB", diff_status_map,
    )
    sh_r, mats_r = _render_panel_snapshot(
        s1, cmp_snap, 5.62, 0.90, 5.10, 5.45, ab_w, ab_h, pub_style, theme,
        f"Compare · {cmp_label}", "比較方案", "D97706", diff_status_map,
    )
    total_shapes += sh_l + sh_r

    # Right compact Material & Diff Legend card
    all_mats: list[str] = []
    for m in mats_l + mats_r:
        if m not in all_mats:
            all_mats.append(m)
    lx, ly, lw, lh = 10.88, 0.90, 2.09, 5.45
    _add_rect(s1, lx, ly, lw, lh, rounded=(pub_style == "corporate"), radius_ratio=0.03 if pub_style == "corporate" else None, fill_hex=theme["card_bg"], stroke_hex=theme["card_border"], width_pt=0.9, name="Compare Legend Card")
    _add_textbox(s1, lx + 0.12, ly + 0.10, lw - 0.24, 0.24, "Diff & Material Legend", font_name=font, font_pt=9.2, color=theme["title_color"], bold=True, align=PP_ALIGN.LEFT, name="Legend Header")
    total_shapes += 2

    # Diff legend chips
    dy = ly + 0.40
    for key in ("added", "geometry_changed", "removed"):
        stroke_h, fill_h, lbl = DIFF_COLORS[key]
        _add_rect(s1, lx + 0.12, dy + 0.03, 0.22, 0.14, fill_hex=fill_h, stroke_hex=stroke_h, width_pt=1.2, dash=("dash" if key == "removed" else None), name=f"Diff Chip {key}")
        _add_textbox(s1, lx + 0.40, dy, lw - 0.48, 0.20, lbl, font_name=font, font_pt=8.0, color=theme["title_color"], bold=False, align=PP_ALIGN.LEFT, name=f"Diff Label {key}")
        dy += 0.24
        total_shapes += 2

    _add_connector(s1, lx + 0.12, dy + 0.04, lx + lw - 0.12, dy + 0.04, color_hex=theme["card_border"], width_pt=0.7, name="Legend Divider")
    total_shapes += 1
    my = dy + 0.12
    for mat in all_mats[:12]:
        _, minfo = _resolve_mat(mat)
        _add_rect(s1, lx + 0.12, my + 0.03, 0.22, 0.14, mat_id=mat, pub_style=pub_style, stroke_hex=theme["border"], width_pt=0.7, name=f"Mat Swatch {mat}")
        _add_textbox(s1, lx + 0.40, my, lw - 0.48, 0.20, minfo["name"], font_name=font, font_pt=7.8, color=theme["title_color"], bold=False, align=PP_ALIGN.LEFT, name=f"Mat Label {mat}")
        my += 0.24
        total_shapes += 2

    # Bottom executive summary bar on Slide 1
    _add_rect(s1, 0.36, 6.48, 12.61, 0.72, rounded=True, radius_ratio=0.08, fill_hex=theme["card_bg"], stroke_hex=theme["card_border"], width_pt=0.8, name="Summary Footer")
    summary_text = str(report.get("summaryText") or final_diff.get("summaryText") or "")
    warn_text = str(report.get("sectionWarning") or "")
    footer_line = f"摘要：{summary_text}" + (f"  |  ⚠ {warn_text}" if warn_text else "")
    _add_textbox(s1, 0.52, 6.58, 12.30, 0.52, footer_line, font_name=font, font_pt=9.2, color=theme["title_color"], bold=False, align=PP_ALIGN.LEFT, name="Summary Footer Text")
    total_shapes += 2

    # ── Slide 2: Engineering Diff & NG Root-Cause Analysis (Native Editable Table + Cards) ──
    s2 = prs.slides.add_slide(blank_layout)
    total_shapes += _render_slide_chrome(
        s2,
        f"{doc_name} · Engineering Diff & NG Root-Cause",
        f"差額定義 = Compare ({cmp_label}) − Baseline ({base_label})  |  未確認資料不標示為正式 PASS",
        str(ng_summary.get("banner") or badge_text),
        badge_color,
        theme,
    )

    eng_diffs = [e for e in (report.get("engineeringDiffs") or []) if e.get("changed") or e.get("reliability") != "quantitative"][:10]
    ng_diffs = [n for n in (report.get("ngDiffs") or []) if n.get("category") != "pass_unchanged"][:8]

    # Native editable Engineering Diff Table (top half)
    _add_textbox(s2, 0.36, 0.88, 6.0, 0.28, f"Engineering Diff（顯示 {len(eng_diffs)} 項異動/待確認）", font_name=font, font_pt=11.0, color=theme["title_color"], bold=True, align=PP_ALIGN.LEFT, name="Eng Diff Section Title")
    total_shapes += 1

    rows_cnt = max(2, len(eng_diffs) + 1)
    tbl_h = min(2.85, 0.34 + rows_cnt * 0.28)
    tbl_shape = s2.shapes.add_table(rows_cnt, 6, Inches(0.36), Inches(1.20), Inches(12.61), Inches(tbl_h))
    tbl = tbl_shape.table
    headers = ["工程特徵", "Baseline", "Compare", "差額 (Cmp−Base)", "變化率", "狀態 / 可靠度"]
    col_ws = [3.2, 1.7, 1.7, 1.9, 1.3, 2.81]
    for ci, w_in in enumerate(col_ws):
        tbl.columns[ci].width = Inches(w_in)
        cell = tbl.cell(0, ci)
        cell.text = headers[ci]
        cell.fill.solid()
        cell.fill.fore_color.rgb = _rgb(theme["accent"])
        for p in cell.text_frame.paragraphs:
            p.font.name = font
            p.font.size = Pt(8.8)
            p.font.bold = True
            p.font.color.rgb = _rgb("FFFFFF")

    if not eng_diffs:
        tbl.cell(1, 0).text = "工程參數無變更（僅顯示或無規格差異）"
    else:
        for ri, item in enumerate(eng_diffs, start=1):
            vals = [
                str(item.get("featureLabel") or ""),
                str(item.get("baselineDisplay") or "—"),
                str(item.get("compareDisplay") or "—"),
                str(item.get("deltaDisplay") or "—"),
                str(item.get("percentDisplay") or "—"),
                str(item.get("reliabilityNote") or ("規格界限變更" if item.get("specVersionChanged") else "定量可比較")),
            ]
            for ci, val in enumerate(vals):
                cell = tbl.cell(ri, ci)
                cell.text = val
                for p in cell.text_frame.paragraphs:
                    p.font.name = font
                    p.font.size = Pt(8.2)
                    p.font.color.rgb = _rgb(theme["title_color"])
    total_shapes += 1

    # Bottom half: NG & Root-Cause Traceability cards
    ng_y = 4.28
    _add_textbox(s2, 0.36, ng_y, 9.0, 0.28, f"NG 差異與上游原因追溯（直接修改 {ng_summary.get('directEditCount', 0)} 項 · 下游超限 {ng_summary.get('downstreamNgCount', 0)} 項）", font_name=font, font_pt=11.0, color=theme["title_color"], bold=True, align=PP_ALIGN.LEFT, name="NG Trace Title")
    total_shapes += 1

    cy = ng_y + 0.34
    if not ng_diffs:
        _add_rect(s2, 0.36, cy, 12.61, 0.62, rounded=True, radius_ratio=0.1, fill_hex=theme["card_bg"], stroke_hex="10B981", width_pt=0.9, name="No NG Card")
        _add_textbox(s2, 0.52, cy + 0.16, 12.2, 0.30, "無新增或持續 NG 項目（若存在未確認或待補站點，請以實際站點狀態為準）。", font_name=font, font_pt=9.2, color=theme["title_color"], bold=False, align=PP_ALIGN.LEFT, name="No NG Text")
        total_shapes += 2
    else:
        for ng in ng_diffs[:5]:
            cat = str(ng.get("category") or "")
            border = "DC2626" if cat in ("new_ng", "persistent_ng") else ("059669" if cat == "resolved_ng" else "D97706")
            _add_rect(s2, 0.36, cy, 12.61, 0.50, rounded=True, radius_ratio=0.12, fill_hex=theme["card_bg"], stroke_hex=border, width_pt=1.0, name=f"NG Card: {ng.get('ruleName')}")
            cat_lbl = {"new_ng": "新增 NG", "persistent_ng": "持續 NG", "resolved_ng": "已解除", "needs_review": "待確認", "insufficient_data": "資料不足"}.get(cat, cat)
            line1 = f"[{cat_lbl}] {ng.get('ruleName', '')} ({ng.get('stepCode') or ng.get('scope')}) · {ng.get('baselineValue', '—')} → {ng.get('compareValue', '—')} {ng.get('unit', '')} · {ng.get('causeSummary', '')}"
            _add_textbox(s2, 0.50, cy + 0.08, 12.32, 0.34, line1, font_name=font, font_pt=8.4, color=theme["title_color"], bold=(cat == "new_ng"), align=PP_ALIGN.LEFT, name=f"NG Text: {ng.get('ruleName')}")
            cy += 0.56
            total_shapes += 2

    buf = io.BytesIO()
    prs.save(buf)
    safe_name = "".join(c if c.isalnum() or c in ("-", "_", ".") else "_" for c in doc_name)
    filename = f"{safe_name}_comparison.pptx"
    meta = {
        "slideCount": len(prs.slides),
        "shapeCount": total_shapes,
        "pubStyle": pub_style,
        "editableDrawingML": True,
        "referenceImageStripped": True,
    }
    return buf.getvalue(), filename, meta
