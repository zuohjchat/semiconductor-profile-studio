"""Local-only, opt-in importer. There is no path argument on the API or MCP."""
import argparse
import csv
import json
from pathlib import Path
from xml.etree.ElementTree import ParseError
from zipfile import BadZipFile, ZipFile

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

from .flow import Flow, Station

HEADINGS = ("Station", "Operation", "Text", "Value", "Unit")


def _records(table, sheet):
    # Row-oriented and transposed tables have an explicit, unambiguous header.
    if not table or not table[0]:
        raise ValueError("找不到表頭")
    if tuple(table[0]) == HEADINGS:
        lines = table[1:]
        ranges = [f"A{i}:E{i}" for i in range(2, len(lines) + 2)]
    elif tuple(r[0] for r in table if r) == HEADINGS and len(table) == 5:
        lines = list(zip(*table, strict=True))[1:]
        ranges = [f"{c}1:{c}5" for c in (get_column_letter(i) for i in range(2, len(lines) + 2))]
    else:
        raise ValueError("需要 Station, Operation, Text, Value, Unit 表頭或首欄")
    for line, cells in zip(lines, ranges, strict=True):
        station, operation, text, value, unit = line
        yield Station(station=station, operation=operation, text=text, sheet=sheet, cells=cells,
                      value=float(value) if value else None, unit=unit or None)


def _table(rows):
    result = []
    for row in rows:
        if len(row) > 16 or len(result) >= 16:
            raise ValueError("試驗表超過 16 × 16")
        if any(str(c).lstrip().startswith("=") for c in row):
            raise ValueError("不接受公式，請核對後提供明載數值")
        result.append(["" if c is None else str(c) for c in row])
    return result


def parse_flow(path: Path, sheet: str | None = None) -> Flow:
    if path.stat().st_size > 2 * 1024**2:
        raise ValueError("試驗檔案上限為 2 MiB")
    if path.suffix.lower() == ".csv":
        if sheet:
            raise ValueError("CSV 沒有工作表")
        with path.open(encoding="utf-8-sig", newline="") as stream:
            table = _table(csv.reader(stream, strict=True))
        sheet = "CSV"
    elif path.suffix.lower() == ".xlsx":
        with ZipFile(path) as archive:
            if len(archive.infolist()) > 128 or sum(i.file_size for i in archive.infolist()) > 8 * 1024**2:
                raise ValueError("試驗工作簿解壓後過大")
        book = load_workbook(path, read_only=True, data_only=False, keep_links=False)
        try:
            if not sheet and len(book.sheetnames) != 1:
                raise ValueError("請明確指定 --sheet")
            ws = book[sheet or book.sheetnames[0]]
            if (ws.max_column or 0) > 16 or (ws.max_row or 0) > 16:
                raise ValueError("試驗表超過 16 × 16")
            sheet = ws.title
            table = _table(ws.values)
        finally:
            book.close()
    else:
        raise ValueError("僅接受 xlsx 或 UTF-8 CSV")
    return Flow(rows=list(_records(table, sheet)), groups=["epi", "poly"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="僅解析已獲授權的 SiC 合成案例格式")
    parser.add_argument("file", type=Path)
    parser.add_argument("--sheet")
    args = parser.parse_args()
    try:
        flow = parse_flow(args.file, args.sheet)
    except (ValueError, OSError, KeyError, csv.Error, BadZipFile, ParseError) as exc:
        parser.error(f"無法解析，請核對檔案、工作表、六站表頭與數值單位 ({type(exc).__name__})")
    print(json.dumps({"flow": flow.model_dump(exclude_none=True)}, ensure_ascii=False, indent=2))
