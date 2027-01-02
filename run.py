import os
import shutil
import argparse
from scripts.doctor import DEFAULT_PORT, parse_port, port_in_use
import subprocess
import sys
from pathlib import Path

base = Path(__file__).resolve().parent
mode = sys.argv[1] if len(sys.argv) > 1 else "doctor"


def call(folder, *args):
    subprocess.run(args, cwd=base / folder, check=True)


if mode == "doctor":
    from scripts.doctor import diagnose
    diagnose()
    print("Python", sys.version.split()[0], sys.executable)
    for exe in ("node", "npm", "uv"):
        located = shutil.which(exe)
        if located:
            call(".", located, "--version")
elif mode in ("init", "inspect", "backup", "restore", "migrate"):
    if not (base / "scripts/storage.py").exists():
        raise SystemExit("No storage adapter installed")
    from scripts.storage import maintain
    maintain(base)
elif mode == "setup":
    call("frontend", shutil.which("npm") or "npm", "ci", "--no-audit", "--no-fund")
    call("backend", "uv", "sync", "--frozen")
elif mode == "check":
    sys.path.insert(0, str(base / "scripts"))
    from health import run_check
    raise SystemExit(run_check())
elif mode == "start":
    if not (base / "frontend/dist/index.html").exists():
        raise SystemExit("尚未建置前端畫面，請先執行：python run.py check")
    parser = argparse.ArgumentParser(allow_abbrev=False)
    parser.add_argument("--port", default=os.getenv("FOUNDRY_PORT", str(DEFAULT_PORT)))
    port = parse_port(parser.parse_args(sys.argv[2:]).port)
    if port_in_use(port):
        raise SystemExit(
            f"Port {port} 已被占用。請先停止原本的服務（Ctrl+C），或改用：python run.py start --port {port + 1}"
        )
    os.environ.setdefault("FOUNDRY_AUTH", (base / "auth-mode.txt").read_text(encoding="utf8").strip())
    print(f"Authentication: {os.environ['FOUNDRY_AUTH']} | URL: http://127.0.0.1:{port}/", flush=True)
    call("backend", "uv", "run", "--frozen", "python", "-m", "uvicorn", "app.main:create_app", "--factory",
         "--host", "127.0.0.1", "--port", str(port), "--no-access-log", "--no-proxy-headers")
else:
    raise SystemExit(f"doctor | setup | check | start [--port {DEFAULT_PORT}] | init | inspect | backup | migrate | restore")
