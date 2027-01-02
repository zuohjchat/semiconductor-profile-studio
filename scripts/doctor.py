import os
import shutil
import socket
import subprocess
import sys
from pathlib import Path

DEFAULT_PORT = 8787


def port_in_use(port: int) -> bool:
    with socket.socket() as sock:
        try:
            sock.bind(("127.0.0.1", port))
        except OSError:
            return True
        return False


def detect_socks_proxy():
    found = []
    for key in ("ALL_PROXY", "all_proxy", "HTTP_PROXY", "http_proxy", "HTTPS_PROXY", "https_proxy"):
        val = os.getenv(key, "").strip()
        if val.lower().startswith("socks"):
            if key.upper() not in found:
                found.append(key)
    return found


def parse_port(value):
    try:
        port = int(value)
        if 1 <= port <= 65535:
            return port
    except ValueError:
        pass
    raise SystemExit("請指定 1 到 65535 的連接埠（--port 或 FOUNDRY_PORT）")


def diagnose():
    root = Path(__file__).resolve().parents[1]
    problems = []
    warnings = []
    port = parse_port(os.getenv("FOUNDRY_PORT", str(DEFAULT_PORT)))

    if not (3, 12) <= sys.version_info[:2] < (3, 14):
        problems.append("Python 版本不符：請安裝 Python 3.12 或 3.13。")
    else:
        print(f"[OK] Python {sys.version.split()[0]}")

    for tool, hint in (
        ("node", "請安裝 Node.js 24 LTS（內含 npm）後重新開啟終端機。"),
        ("npm", "請確認 Node.js 24 已加入 PATH 後重新開啟終端機。"),
        ("uv", "請安裝 uv 套件管理工具並加入 PATH（https://docs.astral.sh/uv/）。"),
    ):
        path = shutil.which(tool)
        if not path:
            problems.append(f"缺少 {tool}：{hint}")
        else:
            print(f"[OK] {tool} ({path})")

    if shutil.which("node"):
        version = subprocess.check_output(["node", "--version"], text=True).strip()
        major, minor, *_ = map(int, version.lstrip("v").split("."))
        if (major, minor) < (22, 12) and not (major == 20 and minor >= 19):
            problems.append(f"Node.js 版本過舊（{version}）：Vite 7 需要 Node.js 22.12+ 或 24 LTS。")

    socks = detect_socks_proxy()
    if socks:
        warnings.append(
            f"偵測到 SOCKS 代理環境變數（{', '.join(socks)}）。本機測試與 127.0.0.1 不需要 SOCKS 代理，"
            "run.py check 會自動避開本機測試代理；若手動執行 pytest 遇 socksio 錯誤，請在隔離測試程序取消 SOCKS 變數。"
        )

    if (root / "scripts/storage.py").is_file():
        from scripts.storage import inspect_path
        inspect_path(root, problems)

    mode = os.getenv("FOUNDRY_AUTH", (root / "auth-mode.txt").read_text(encoding="utf8").strip())
    if mode == "enterprise":
        for key in ("ISSUER", "ORIGIN", "CLIENT_ID", "CLIENT_SECRET", "ROLE_PATH"):
            if not os.getenv("OIDC_" + key, "").strip():
                problems.append(f"企業登入缺少環境變數 OIDC_{key}（請由受控環境注入，勿寫入程式庫）。")
        print("[OK] 驗證模式：enterprise（企業 OIDC）")
    elif mode != "local" or any(key.startswith("OIDC_") for key in os.environ):
        problems.append("驗證設定衝突：請確認 FOUNDRY_AUTH 為 local 或 enterprise，且 local 模式不可混入 OIDC_* 變數。")
    else:
        print("[OK] 驗證模式：local（本機合成身分，僅限 127.0.0.1 開發測試）")

    if port_in_use(port):
        warnings.append(
            f"Port {port} 已被占用：請先確認是否已有舊服務在執行（http://127.0.0.1:{port}/api/health），"
            f"或改用 python run.py start --port {port + 1} 啟動。"
        )
    else:
        print(f"[OK] 本機連接埠 {port} 可用")

    for note in warnings:
        print(f"[WARN] {note}")

    if problems:
        print("\n[FAIL] 發現以下環境問題，請先修正後再執行 setup / check：")
        for item in problems:
            print(" -", item)
        print("\n可直接貼給 Copilot 協助排查：")
        print("  /repair 我執行 python run.py doctor 失敗，環境回報：" + "；".join(problems))
        raise SystemExit(1)
