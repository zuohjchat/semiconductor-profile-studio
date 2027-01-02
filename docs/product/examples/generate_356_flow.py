"""Generate realistic 356-step synthetic Process Flow CSV and multi-sheet XLSX."""
from __future__ import annotations

import csv
from pathlib import Path
from openpyxl import Workbook

OUT_DIR = Path(__file__).resolve().parent

HEADERS = ["StepCode", "StepName", "Category", "Value", "Unit", "KeyStep", "Note"]

TEMPLATES = [
    ("RCA Pre-Clean", "Clean", "", "", "N", "Non-geometric wet clean"),
    ("Inline CD-SEM Metrology", "Metrology", "48.5", "nm", "N", "Inline monitoring"),
    ("Photo Resist Coat & Bake", "Photo", "1.2", "um", "N", "Mask alignment"),
    ("Dry Etch Trim", "Etch", "25", "nm", "N", "Trim etch"),
    ("Ash & Wet Strip", "Clean", "", "", "N", "Resist strip"),
    ("Oxide Liner Dep", "Oxide", "150", "A", "N", "150 Angstrom liner"),
    ("Thermal Anneal", "Thermal", "", "", "N", "Anneal step"),
    ("Defect Inspection", "Metrology", "", "", "N", "Optical check"),
]


def build_rows() -> list[list[str]]:
    rows: list[list[str]] = [
        ["0010", "Substrate & Initial Dielectric Dep", "Dep", "200", "nm", "Y", "S010 Spec 160-220 nm"],
        ["0020", "N- Drift EPI Growth", "EPI", "10", "um", "Y", "10 um N- drift"],
        ["0030", "Dielectric Etch Back (-120 nm)", "Etch", "120", "nm", "Y", "Remaining >= 60 nm"],
        ["0040", "Gate Trench Photo & RIE Etch", "Etch", "1.5", "um", "Y", "Gate trench"],
        ["0050", "Gate Oxide Thermal Oxidation", "Oxide", "50", "nm", "Y", "50 +/- 5 nm"],
        ["0060", "Poly-Si Trench Fill", "Dep", "0.8", "um", "Y", "Poly fill"],
        ["0070", "Manual CMP Profile Adjustment", "CMP", "", "", "Y", "Protected manual step"],
    ]
    for idx in range(8, 357):
        code = f"{idx * 10:04d}"
        name, cat, val, unit, key, note = TEMPLATES[(idx - 8) % len(TEMPLATES)]
        if idx == 13:
            name, cat, val, unit, key, note = "ILD Cap Oxide Dep (+100 nm)", "Dep", "100", "nm", "Y", "Final total >= 160 nm"
        elif idx % 40 == 0 or idx == 356:
            key = "Y"
        if idx % 37 == 0:
            val, unit, note = "", "", "Missing param - pending confirmation"
        rows.append([code, name, cat, val, unit, key, note])
    return rows


def main() -> None:
    rows = build_rows()
    csv_path = OUT_DIR / "fab-356-steps.csv"
    with csv_path.open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(HEADERS)
        w.writerows(rows)

    xlsx_path = OUT_DIR / "fab-356-steps.xlsx"
    wb = Workbook()
    ws_all = wb.active
    ws_all.title = "Flow_All_356"
    ws_all.append(HEADERS)
    for r in rows:
        ws_all.append(r)

    ws_feol = wb.create_sheet("FEOL_Flow")
    ws_feol.append(HEADERS)
    for r in rows[:180]:
        ws_feol.append(r)

    ws_beol = wb.create_sheet("BEOL_Flow")
    ws_beol.append(HEADERS)
    for r in rows[180:]:
        ws_beol.append(r)

    wb.save(xlsx_path)
    print(f"Generated {csv_path.name} ({len(rows)} rows) and {xlsx_path.name} (3 sheets)")


if __name__ == "__main__":
    main()
