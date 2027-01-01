import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone

from guard import ROOT, scan

PROTECTED = ("templates", "frontend/showcase.mjs", "auth-mode.txt", "backend/app/identity.py", "backend/app/product.py", "run.py", "scripts", ".github", "backend/tests", "backend/pyproject.toml",
             "backend/uv.lock", "frontend/architecture.mjs", "frontend/package*.json",
             "frontend/tsconfig*.json", "frontend/vite.config.*", ".gitignore")


def review():
    base = os.environ.get("FOUNDRY_BASE") or "HEAD"

    def git(*args):
        return subprocess.check_output(["git", "-c", "core.quotePath=false", *args],
                                       cwd=ROOT, encoding="utf8", stderr=subprocess.DEVNULL).splitlines()

    try:
        sha, = git("rev-parse", "--verify", "--end-of-options", base + "^{commit}")
        paths = git("diff", "--no-renames", "--name-only", sha, "--", *PROTECTED)
        paths += git("ls-files", "--others", "--exclude-standard", "--", *PROTECTED)
    except (OSError, subprocess.CalledProcessError, ValueError):
        return None, []
    return sha, [dict(file=p, line=1, rule="review", severity="warning",
                      reason="驗收工具、依賴、指引或測試有變更",
                      fix="請第二人核對差異、舊預期和反例，確認沒有降低標準") for p in sorted(set(paths))]


def local_test_env():
    env = dict(os.environ)
    for key in ("ALL_PROXY", "all_proxy", "HTTP_PROXY", "http_proxy", "HTTPS_PROXY", "https_proxy"):
        if env.get(key, "").strip().lower().startswith("socks"):
            env.pop(key, None)
    existing = env.get("NO_PROXY") or env.get("no_proxy") or ""
    extra = "127.0.0.1,localhost,testserver"
    env["NO_PROXY"] = f"{existing},{extra}".strip(",")
    return env


def execute(name, folder, args, findings, fix, env=None):
    # Keep compiler output in the terminal. Persist locations, never source snippets.
    with subprocess.Popen(args, cwd=ROOT / folder, stdout=subprocess.PIPE,
                          stderr=subprocess.STDOUT, encoding="utf8", errors="replace", env=env) as proc:
        locations = set()
        for line in proc.stdout:
            print(line, end="")
            match = re.match(r"^(src/[^():]+)\((\d+),\d+\): error (TS\d+)", line.replace("\\", "/"))
            if name == "TypeScript" and match:
                locations.add(match.groups())
        code = proc.wait()
    if code:
        for file, line, rule in sorted(locations):
            findings.append(dict(file=folder + "/" + file, line=int(line), rule=rule,
                                 severity="error", reason="型別檢查失敗", fix=fix))
    return code


def run_check():
    report = ROOT / "health.json"
    data = dict(created=datetime.now(timezone.utc).isoformat(), status="incomplete", stages=[], findings=[])
    stages, findings = data["stages"], data["findings"]

    def save():
        tmp = report.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf8")
        tmp.replace(report)

    def stage(name, status, fix="", code=None):
        stages.append(dict(name=name, status=status, fix=fix, exitCode=code))
        save()

    save()
    try:
        findings.extend(scan())
        stage("架構", "failed" if any(i["severity"] == "error" for i in findings) else "passed")
    except Exception as exc:
        stage("架構", "failed", f"{type(exc).__name__}，執行 python scripts/guard.py 定位，確認工具與來源完整")
    data["base"], changes = review()
    findings.extend(changes)
    if data["base"]:
        stage("保護檔差異", "review" if changes else "passed")
    else:
        stage("保護檔差異", "skipped", "無法取得 Git 基準，請與可信原版逐檔比對")

    npm = shutil.which("npm") or "npm"
    with tempfile.TemporaryDirectory(prefix="foundry-pytest-") as basetemp:
        commands = [
            ("治理回歸", ".", [sys.executable, "-m", "unittest", "discover", "-s", "scripts"],
             "檢查 scripts/test_guard.py 失敗案例與分析器依賴", None),
            ("Headless", "frontend", ["node", "scripts/build-headless.mjs", "--check"],
             "執行 node frontend/scripts/build-headless.mjs 並審查差異", None),
            ("TypeScript", "frontend", [npm, "run", "typecheck"], "依上方檔名行號核對型別與 API 契約", None),
            ("Vite", "frontend", [npm, "run", "bundle"], "依上方訊息核對元件、匯入和打包設定", None),
            ("API", "backend", ["uv", "run", "--locked", "python", "-m", "pytest", "-q", "--basetemp", basetemp],
             "檢查 uv 鎖檔、暫存目錄權限及上方失敗測試", local_test_env()),
        ]
        for name, folder, args, fix, env in commands:
            print(f"\n[{name}] {folder} > {' '.join(args)}", flush=True)
            try:
                code = execute(name, folder, args, findings, fix, env=env)
            except OSError:
                stage(name, "failed", "無法啟動，請執行 python run.py doctor 和 setup")
            else:
                stage(name, "failed" if code else "passed", fix if code else "", code)

    failed = any(s["status"] == "failed" for s in stages)
    needs_review = any(s["status"] in {"review", "skipped"} for s in stages) or bool(findings)
    data["status"] = "failed" if failed else "review" if needs_review else "passed"
    save()
    labels = {"failed":"失敗", "review":"待人工確認", "skipped":"未執行", "passed":"通過"}
    print("\n專案健康檢查", labels[data["status"]], "（health.json）")
    for s in stages:
        print(s["name"], labels[s["status"]], s["fix"])
    for item in findings:
        print("錯誤" if item["severity"] == "error" else "提醒",
              "{file}:{line} [{rule}] {reason} → {fix}".format(**item))
    if failed:
        print("請 Copilot 重現上述失敗，保留原驗收條件，修正根因後重跑 python run.py check。")
    return int(failed)
