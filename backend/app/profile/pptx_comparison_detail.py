"""Height-aware native editable DrawingML pagination for Phase 4 comparison detail slides."""
from __future__ import annotations

import math
import unicodedata
from typing import Any

from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt

from .pptx_drawingml import _add_rect, _add_textbox, _rgb

ENG_HEADERS = ["工程特徵", "Baseline", "Compare", "差額 (Cmp−Base)", "變化率", "狀態 / 可靠度"]
ENG_COL_WIDTHS = [3.2, 1.7, 1.7, 1.9, 1.3, 2.81]
ENG_FONT_PT = 8.2


def _text_width_em(text: str) -> float:
    """Estimate rendered width in em units (CJK/full-width ≈ 1, ASCII ≈ 0.55)."""
    total = 0.0
    for ch in text:
        if unicodedata.east_asian_width(ch) in ("W", "F") or ord(ch) > 0x2E80:
            total += 1.0
        else:
            total += 0.55
    return total


def _estimate_lines(text: str, width_in: float, font_pt: float) -> int:
    usable_in = max(0.2, width_in - 0.12)
    chars_per_line = max(1.0, usable_in * 72.0 / max(1.0, font_pt))
    return max(1, math.ceil(_text_width_em(str(text or "")) / chars_per_line))


def _eng_row(item: dict[str, Any]) -> list[str]:
    return [
        str(item.get("featureLabel") or ""),
        str(item.get("baselineDisplay") or "—"),
        str(item.get("compareDisplay") or "—"),
        str(item.get("deltaDisplay") or "—"),
        str(item.get("percentDisplay") or "—"),
        str(item.get("reliabilityNote") or ("規格界限變更" if item.get("specVersionChanged") else "定量可比較")),
    ]


def _eng_row_height(row: list[str], widths: list[float] | None = None) -> float:
    cols = widths or ENG_COL_WIDTHS
    return max(0.26, max(_estimate_lines(val, cols[ci], ENG_FONT_PT) for ci, val in enumerate(row)) * (ENG_FONT_PT / 72.0) * 1.32 + 0.08)


def _ng_card_lines(ng: dict[str, Any]) -> list[str]:
    cat_lbl = {
        "new_ng": "新增 NG", "persistent_ng": "持續 NG", "resolved_ng": "已解除",
        "needs_review": "待確認", "insufficient_data": "資料不足",
    }.get(str(ng.get("category") or ""), str(ng.get("category") or ""))
    mapping = {
        "missing_spec": "缺少原有規格", "disabled_spec": "已停用",
        "unmatched_spec": "無法對應", "added_spec": "新增規格",
    }.get(str(ng.get("specMappingStatus") or ""), "")
    badges = "/".join(x for x in (cat_lbl, mapping) if x)
    return [
        f"[{badges}] {ng.get('ruleName', '')} ({ng.get('stepCode') or ng.get('scope')}) · "
        f"{ng.get('baselineValue', '—')} → {ng.get('compareValue', '—')} {ng.get('unit', '')} · "
        f"{ng.get('causeSummary', '')}",
        f"界限：{ng.get('baselineLimitsText', '—')} → {ng.get('compareLimitsText', '—')}"
        + (f" · 版本 {ng.get('baselineSpecVersion', '—')} → {ng.get('compareSpecVersion', '—')}" if ng.get("baselineSpecVersion") or ng.get("compareSpecVersion") else ""),
    ]


def _ng_card_height(ng: dict[str, Any]) -> float:
    lines = _ng_card_lines(ng)
    n = sum(_estimate_lines(txt, 12.20, 8.4) for txt in lines)
    return max(0.52, 0.16 + n * 0.145 + 0.12)


def _render_ng_card(slide, ng: dict[str, Any], y: float, h: float, font: str, theme: dict[str, Any], idx: int | None = None) -> int:
    cat = str(ng.get("category") or "")
    border = "DC2626" if cat in ("new_ng", "persistent_ng") else ("059669" if cat == "resolved_ng" else "D97706")
    prefix = f"#{idx} " if idx is not None else ""
    _add_rect(slide, 0.36, y, 12.61, h, rounded=True, radius_ratio=0.06, fill_hex=theme["card_bg"], stroke_hex=border, width_pt=1.0, name=f"NG Card: {ng.get('ruleName')}")
    lines = _ng_card_lines(ng)
    lines[0] = prefix + lines[0]
    _add_textbox(slide, 0.50, y + 0.08, 12.32, h - 0.14, "\n".join(lines), font_name=font, font_pt=8.4,
                 color=theme["title_color"], bold=(cat == "new_ng"), align=PP_ALIGN.LEFT, name=f"NG Text: {ng.get('ruleName')}")
    return 2


def _render_table_page(slide, headers: list[str], col_widths: list[float], rows: list[list[str]],
                       title: str, font: str, theme: dict[str, Any]) -> int:
    """Render one height-aware native editable table page; returns shape count."""
    _add_textbox(slide, 0.36, 0.88, 12.0, 0.28, title, font_name=font, font_pt=11.0,
                 color=theme["title_color"], bold=True, align=PP_ALIGN.LEFT, name=f"{title} Header")
    font_pt = 8.0
    header_h = 0.30
    row_heights = [_eng_row_height(row, col_widths) for row in rows]
    total_h = header_h + sum(row_heights)
    tbl_shape = slide.shapes.add_table(len(rows) + 1, len(headers), Inches(0.36), Inches(1.20),
                                       Inches(sum(col_widths)), Inches(total_h))
    tbl = tbl_shape.table
    for ci, (hdr, w_in) in enumerate(zip(headers, col_widths)):
        tbl.columns[ci].width = Inches(w_in)
        cell = tbl.cell(0, ci)
        cell.text = hdr
        cell.fill.solid()
        cell.fill.fore_color.rgb = _rgb(theme["accent"])
        for p in cell.text_frame.paragraphs:
            p.font.name, p.font.size, p.font.bold, p.font.color.rgb = font, Pt(8.6), True, _rgb("FFFFFF")
    tbl.rows[0].height = Inches(header_h)
    for ri, (row, h) in enumerate(zip(rows, row_heights), start=1):
        tbl.rows[ri].height = Inches(h)
        for ci, val in enumerate(row):
            cell = tbl.cell(ri, ci)
            cell.text = val
            cell.text_frame.word_wrap = True
            for p in cell.text_frame.paragraphs:
                p.font.name, p.font.size, p.font.color.rgb = font, Pt(font_pt), _rgb(theme["title_color"])
    return 2


def render_detail_slides(prs, blank_layout, doc_name: str, base_label: str, cmp_label: str,
                         badge_text: str, badge_color: str, report: dict[str, Any],
                         theme: dict[str, Any], render_chrome) -> int:
    """Render complete, traceable itemized details with dynamic height-based pagination."""
    font = theme["font"]
    eng_diffs = [e for e in (report.get("engineeringDiffs") or []) if e.get("changed") or e.get("reliability") != "quantitative"]
    ng_diffs = [n for n in (report.get("ngDiffs") or []) if n.get("category") != "pass_unchanged"]
    shapes = 0

    eng_rows = [(i + 1, _eng_row(e)) for i, e in enumerate(eng_diffs)]
    detail_widths = [0.42] + [w * (12.61 - 0.42 - 0.06) / 12.61 for w in ENG_COL_WIDTHS]
    page_idx = 0
    cursor = 0
    eng_page_count = max(1, math.ceil(sum(_eng_row_height(r, detail_widths) for _, r in eng_rows) / 5.5)) if eng_rows else 0
    while cursor < len(eng_rows):
        page_idx += 1
        slide = prs.slides.add_slide(blank_layout)
        shapes += render_chrome(
            slide, f"{doc_name} · Engineering Diff 明細（{page_idx}/{eng_page_count}）",
            f"完整可追查明細  |  Compare ({cmp_label}) − Baseline ({base_label})  |  共 {len(eng_rows)} 項",
            badge_text, badge_color, theme,
        )
        page_rows: list[list[str]] = []
        used = 0.30
        while cursor < len(eng_rows):
            idx, row = eng_rows[cursor]
            rh = _eng_row_height(row, detail_widths)
            if page_rows and used + rh > 5.75:
                break
            page_rows.append([f"#{idx}"] + row)
            used += rh
            cursor += 1
        shapes += _render_table_page(slide, ["#"] + ENG_HEADERS, detail_widths, page_rows,
                                     f"Engineering Diff 完整明細（第 {page_idx}/{eng_page_count} 頁，共 {len(eng_rows)} 項）", font, theme)

    ng_page_count = max(1, math.ceil(sum(_ng_card_height(n) + 0.06 for n in ng_diffs) / 6.2)) if ng_diffs else 0
    page_idx = 0
    cursor = 0
    ng_summary = report.get("ngSummary") or {}
    while cursor < len(ng_diffs):
        page_idx += 1
        slide = prs.slides.add_slide(blank_layout)
        shapes += render_chrome(
            slide, f"{doc_name} · NG 原因追溯明細（{page_idx}/{ng_page_count}）",
            f"完整 NG 明細  |  直接修改 {ng_summary.get('directEditCount', 0)} 項 · 下游超限 {ng_summary.get('downstreamNgCount', 0)} 項  |  共 {len(ng_diffs)} 項",
            badge_text, badge_color, theme,
        )
        _add_textbox(slide, 0.36, 0.88, 12.0, 0.28,
                     f"NG 差異與上游原因追溯明細（第 {page_idx}/{ng_page_count} 頁，共 {len(ng_diffs)} 項）",
                     font_name=font, font_pt=11.0, color=theme["title_color"], bold=True, align=PP_ALIGN.LEFT, name="NG Detail Title")
        shapes += 1
        cy = 1.22
        while cursor < len(ng_diffs):
            ng = ng_diffs[cursor]
            h = _ng_card_height(ng)
            if cy + h > 7.18:
                break
            shapes += _render_ng_card(slide, ng, cy, h, font, theme, idx=cursor + 1)
            cy += h + 0.06
            cursor += 1
    return shapes
