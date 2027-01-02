"""General multi-step Process Flow table importer (CSV / XLSX up to 1,000 steps).

Supports custom column mapping, leading-zero preservation (e.g. '0010'), duplicate step names,
multi-sheet inspection, explicit formula rejection, and non-silent row issue reporting.
Preserves backward compatibility with the 6-step SiC POC in `flow_import.py`.
"""
from __future__ import annotations

import csv
import io
from pathlib import Path
from typing import Any
from zipfile import ZipFile

from openpyxl import load_workbook

MAX_FILE_BYTES = 4 * 1024 * 1024
MAX_ROWS = 1000
MAX_COLS = 32

DEFAULT_COLUMN_ALIASES: dict[str, tuple[str, ...]] = {
    "stepCode": ("stepcode", "step_code", "step", "station", "站號", "製程站號", "step id", "step_id"),
    "name": ("name", "stepname", "step_name", "operation", "station_name", "站名", "製程名稱", "步驟"),
    "category": ("category", "module", "type", "分類", "站別", "工段"),
    "value": ("value", "target", "spec", "參數", "數值", "厚度"),
    "unit": ("unit", "單位"),
    "note": ("note", "text", "remark", "說明", "備註"),
    "sourceKey": ("sourcekey", "source_key", "key", "uid"),
    "keyStep": ("keystep", "key_step", "key", "關鍵站"),
}


def _auto_map_columns(headers: list[str]) -> dict[str, int]:
    mapping: dict[str, int] = {}
    lower_headers = [h.strip().lower() for h in headers]
    for field, aliases in DEFAULT_COLUMN_ALIASES.items():
        for idx, h in enumerate(lower_headers):
            if h in aliases and field not in mapping:
                mapping[field] = idx
                break
    return mapping


def _parse_rows_from_matrix(
    matrix: list[list[str]],
    sheet_name: str,
    column_map: dict[str, int] | None = None,
) -> dict[str, Any]:
    if not matrix or not matrix[0]:
        raise ValueError("找不到表頭列")
    headers = [str(c).strip() for c in matrix[0]]
    col_map = column_map if column_map is not None else _auto_map_columns(headers)
    if "stepCode" not in col_map or "name" not in col_map:
        raise ValueError("欄位對應缺少必要欄位：站號 (stepCode) 與 站名 (name)")

    rows: list[dict[str, Any]] = []
    issues: list[dict[str, Any]] = []
    seen_name_counts: dict[str, int] = {}
    code_name_counts: dict[tuple[str, str], int] = {}
    valid_entries: list[tuple[int, list[str], str, str]] = []

    for row_idx, raw_row in enumerate(matrix[1:], start=2):
        # Reject formula cells explicitly — never execute external formulas!
        formula_cols = [i + 1 for i, c in enumerate(raw_row) if str(c).lstrip().startswith("=")]
        if formula_cols:
            issues.append({
                "row": row_idx,
                "sheet": sheet_name,
                "severity": "error",
                "reason": f"第 {row_idx} 列含外部公式（欄 {formula_cols}），已拒絕執行並保留於異常清單",
            })
            continue

        if all(not str(c).strip() for c in raw_row):
            continue

        def _read_cell(r: list[str], field: str) -> str:
            ci = col_map.get(field)
            if ci is None or ci < 0 or ci >= len(r):
                return ""
            return str(r[ci]).strip()

        step_code = _read_cell(raw_row, "stepCode")
        name = _read_cell(raw_row, "name")
        if not step_code or not name:
            issues.append({
                "row": row_idx,
                "sheet": sheet_name,
                "severity": "warning",
                "reason": f"第 {row_idx} 列缺少站號或站名（stepCode='{step_code}', name='{name}'），未靜默略過",
            })
            continue

        seen_name_counts[name] = seen_name_counts.get(name, 0) + 1
        code_name_counts[(step_code, name)] = code_name_counts.get((step_code, name), 0) + 1
        valid_entries.append((row_idx, raw_row, step_code, name))

    has_unit_col = "unit" in col_map
    has_category_col = "category" in col_map
    has_note_col = "note" in col_map

    for row_idx, raw_row, step_code, name in valid_entries:
        def _cell(field: str) -> str:
            ci = col_map.get(field)
            if ci is None or ci < 0 or ci >= len(raw_row):
                return ""
            return str(raw_row[ci]).strip()

        raw_val_str = _cell("value")
        raw_params: dict[str, str | float] | None = None
        if raw_val_str:
            try:
                num = float(raw_val_str)
                if num != num or num in (float("inf"), float("-inf")):
                    raise ValueError("non-finite")
                raw_params = {"value": num}
            except ValueError:
                raw_params = {"rawValue": raw_val_str}
                issues.append({
                    "row": row_idx,
                    "sheet": sheet_name,
                    "severity": "info",
                    "reason": f"第 {row_idx} 列參數「{raw_val_str}」非純數值，已原樣保留文字",
                })

        unit_cell = _cell("unit")
        unit_str: str | None = unit_cell if has_unit_col else None
        cat_cell = _cell("category")
        cat_str: str | None = cat_cell if has_category_col else None
        note_cell = _cell("note")
        note_str: str | None = note_cell if has_note_col else None

        key_raw = _cell("keyStep").lower()
        key_step = key_raw in ("1", "true", "yes", "y", "是", "key") if key_raw else False
        explicit_sk = _cell("sourceKey")
        if explicit_sk:
            source_key: str | None = explicit_sk
            source_key_explicit = True
        elif code_name_counts[(step_code, name)] == 1:
            # Deterministic order-independent key for unique (stepCode, name) within sheet
            source_key = f"auto:{sheet_name}:{step_code}:{name}"
            source_key_explicit = False
        else:
            # Duplicate (stepCode, name) without explicit UID — NEVER fabricate order-dependent key!
            source_key = None
            source_key_explicit = False

        rows.append({
            "sourceKey": source_key,
            "sourceKeyExplicit": source_key_explicit,
            "stepCode": step_code,  # Leading zeros preserved as string!
            "name": name,
            "category": cat_str,
            "keyStep": key_step,
            "sourceRow": row_idx,
            "sourceSheet": sheet_name,
            "rawParams": raw_params,
            "rawUnit": unit_str,
            "sourceNote": note_str,
        })

    duplicate_names = [k for k, v in seen_name_counts.items() if v > 1]
    return {
        "sheet": sheet_name,
        "headers": headers,
        "columnMap": col_map,
        "rows": rows,
        "issues": issues,
        "summary": {
            "totalParsed": len(rows),
            "issueCount": len(issues),
            "duplicateNameCount": len(duplicate_names),
        },
    }


def parse_flow_table_bytes(
    data: bytes,
    filename: str,
    sheet: str | None = None,
    column_map: dict[str, int] | None = None,
) -> dict[str, Any]:
    """Parse CSV or XLSX flow table from bytes safely (no formula execution, no external links)."""
    if len(data) > MAX_FILE_BYTES:
        raise ValueError(f"檔案超過上限 ({MAX_FILE_BYTES // (1024 * 1024)} MiB)")
    suffix = Path(filename).suffix.lower()

    if suffix == ".csv":
        text = data.decode("utf-8-sig")
        reader = csv.reader(io.StringIO(text), strict=True)
        matrix: list[list[str]] = []
        for row in reader:
            if len(row) > MAX_COLS:
                raise ValueError(f"欄數超過上限 {MAX_COLS}")
            if len(matrix) >= MAX_ROWS + 1:
                raise ValueError(f"列數超過上限 {MAX_ROWS}")
            matrix.append(["" if c is None else str(c) for c in row])
        parsed = _parse_rows_from_matrix(matrix, "CSV", column_map)
        parsed["availableSheets"] = ["CSV"]
        return parsed

    if suffix == ".xlsx":
        with ZipFile(io.BytesIO(data)) as zf:
            if len(zf.infolist()) > 256 or sum(i.file_size for i in zf.infolist()) > 16 * 1024 * 1024:
                raise ValueError("工作簿解壓後超過安全上限")
        wb = load_workbook(io.BytesIO(data), read_only=True, data_only=False, keep_links=False)
        try:
            sheets = list(wb.sheetnames)
            target_sheet = sheet if (sheet and sheet in sheets) else sheets[0]
            ws = wb[target_sheet]
            matrix = []
            for row in ws.iter_rows(values_only=True):
                if len(row) > MAX_COLS:
                    raise ValueError(f"欄數超過上限 {MAX_COLS}")
                if len(matrix) >= MAX_ROWS + 1:
                    raise ValueError(f"列數超過上限 {MAX_ROWS}")
                matrix.append(["" if c is None else str(c) for c in row])
            parsed = _parse_rows_from_matrix(matrix, target_sheet, column_map)
            parsed["availableSheets"] = sheets
            return parsed
        finally:
            wb.close()

    raise ValueError("僅支援 UTF-8 CSV 或 XLSX 站表檔案")
