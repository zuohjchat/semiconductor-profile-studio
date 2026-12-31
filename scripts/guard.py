"""Architecture checks. The root parameter is used by isolated regression tests."""
import json
import re
import subprocess
import tempfile
from collections import defaultdict
from pathlib import Path

from backend_guard import inspect_python

ROOT = Path(__file__).resolve().parents[1]
FRONT = {".vue", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".css"}


def cycles(graph, issue):
    done, active = set(), {}

    def visit(file):
        active[file] = len(active)
        for target, line in graph.get(file, {}).items():
            if target in active:
                route = list(active)[active[target]:] + [target]
                issue(file, line, "cycle", "循環引用 " + " → ".join(route),
                      "將雙方需要的契約或純函式移到不依賴兩方的模組")
            elif target not in done:
                visit(target)
        del active[file]
        done.add(file)

    for file in graph:
        if file not in done:
            visit(file)


def scan(root=ROOT):
    findings, graph, bodies = [], defaultdict(dict), {}

    def issue(file, line, rule, reason, fix, severity="error"):
        findings.append(dict(file=file, line=line, rule=rule, reason=reason, fix=fix, severity=severity))

    def edge(file, target, line):
        graph[file][target] = line

    def duplicate(file, line, body):
        first = bodies.setdefault(body, f"{file}:{line}")
        if first != f"{file}:{line}":
            issue(file, line, "duplicate", f"與 {first} 有相同函式內容",
                  "確認是否同一業務判斷，若是就共用正式實作", "warning")

    backend, frontend = {}, {}
    for folder, extensions, files in [("backend/app", {".py"}, backend), ("frontend/src", FRONT, frontend)]:
        for path in sorted((root / folder).rglob("*")):
            if path.suffix not in extensions or not path.is_file():
                continue
            file = path.relative_to(root).as_posix()
            files[file] = text = path.read_text(encoding="utf-8-sig")
            size = len(text.splitlines())
            limit = 150 if path.name == "main.py" else 400 if path.suffix == ".css" else 500
            if size > limit * .6:
                issue(file, limit + 1 if size > limit else 1, "size", f"共 {size} 行，上限 {limit}",
                      "按變更原因拆分，保留單一資料來源", "error" if size > limit else "warning")
            if re.search(r"(^|[._-])part[._-]?\d+$", path.stem, re.I):
                issue(file, 1, "split", "編號無法說明責任", "依使用情境命名並檢查是否需要拆檔", "warning")
        if not files:
            issue(folder, 1, "missing", "找不到來源檔", "確認專案完整及掃描路徑")
    inspect_python(backend, issue, edge, duplicate)
    try:
        with tempfile.TemporaryDirectory(prefix="foundry-scan-") as folder:
            source = Path(folder) / "sources.json"
            source.write_text(json.dumps(frontend, ensure_ascii=False), encoding="utf8")
            result = subprocess.run(["node", str(ROOT / "frontend/architecture.mjs"), str(source)],
                                    capture_output=True, encoding="utf8", errors="replace")
    except OSError as exc:
        issue("frontend/architecture.mjs", 1, "scanner", f"分析器啟動或檔案錯誤 {type(exc).__name__} ({exc.errno})",
              "檢查暫存目錄權限、空間與 Node 執行路徑")
    else:
        collect(result, issue, findings, edge, duplicate)
    cycles(graph, issue)
    return findings


def collect(result, issue, findings, edge, duplicate):
    if result.returncode:
        match = re.search(r"\b(ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND|EAGAIN|ENOENT|EACCES|ENOSPC|EPERM|SyntaxError)\b",
                          result.stderr)
        code = match.group() if match else "Node"
        fix = "執行 python run.py setup 核對分析器依賴" if code.endswith("MODULE_NOT_FOUND") else (
            "檢查暫存目錄、檔案讀取與可用空間" if code.startswith("E") else "檢查分析器與 Node 執行環境")
        issue("frontend/architecture.mjs", 1, "scanner", f"前端分析未完成 {code} (exit {result.returncode})", fix)
        return
    try:
        data = json.loads(result.stdout)
        findings.extend(data["issues"])
        for args in data["edges"]:
            edge(*args)
        for args in data["bodies"]:
            duplicate(*args)
    except (ValueError, KeyError, TypeError):
        issue("frontend/architecture.mjs", 1, "scanner", "分析器輸出格式錯誤", "核對 JSON 輸出與欄位")


if __name__ == "__main__":
    items = scan()
    for item in items:
        print("{severity} {file}:{line} {reason} → {fix}".format(**item))
    raise SystemExit(int(any(i["severity"] == "error" for i in items)))
