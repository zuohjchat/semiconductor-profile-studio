"""Material fills and publication themes for native PPTX."""
from __future__ import annotations

from typing import Any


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
