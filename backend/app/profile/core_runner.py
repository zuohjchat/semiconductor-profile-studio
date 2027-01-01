"""Stateless Node.js subprocess runner for the authoritative TypeScript Profile Core."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import time

from .rule import CoreExecutionError

DEFAULT_CLI_PATH = Path(__file__).resolve().parent / "core" / "profile-core-cli.mjs"


class HeadlessCoreRunner:
    def __init__(self, cli_path: Path | None = None, timeout_sec: float | None = None):
        self.cli_path = Path(cli_path) if cli_path else DEFAULT_CLI_PATH
        env_timeout = os.getenv("PROFILE_CORE_TIMEOUT_SEC", "10")
        self.timeout_sec = timeout_sec if timeout_sec is not None else float(env_timeout)

    def _node_bin(self) -> str:
        node = os.getenv("PROFILE_NODE_BIN") or shutil.which("node")
        if not node:
            raise CoreExecutionError(
                "找不到 Node.js 執行環境，無法執行 Headless 繪圖核心",
                code="NODE_UNAVAILABLE",
                status_code=503,
            )
        return node

    def invoke(self, payload: dict, timeout_sec: float | None = None) -> tuple[dict, float]:
        if not self.cli_path.is_file():
            raise CoreExecutionError(
                f"找不到 Headless Core 建置產物：{self.cli_path.name}",
                code="CORE_BUNDLE_MISSING",
                status_code=503,
            )
        node = self._node_bin()
        limit = timeout_sec if timeout_sec is not None else self.timeout_sec
        encoded = json.dumps(payload, ensure_ascii=False)
        t0 = time.perf_counter()
        try:
            proc = subprocess.run(
                [node, str(self.cli_path)],
                env={k: v for k, v in os.environ.items() if k.upper() != "PROFILE_AI_KEY"},
                input=encoded,
                capture_output=True,
                text=True,
                encoding="utf-8",
                timeout=limit,
                check=False,
            )
        except subprocess.TimeoutExpired as exc:
            raise CoreExecutionError(
                f"Headless 繪圖核心執行逾時（超過 {limit:.1f} 秒），已安全終止子程序",
                code="CORE_TIMEOUT",
                status_code=504,
            ) from exc
        except OSError as exc:
            raise CoreExecutionError(
                f"無法啟動 Headless 繪圖核心：{exc}",
                code="CORE_SPAWN_ERROR",
                status_code=503,
            ) from exc

        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        stdout = (proc.stdout or "").strip()
        if not stdout:
            err_msg = (proc.stderr or "").strip() or f"exit={proc.returncode}"
            raise CoreExecutionError(
                f"Headless 繪圖核心異常終止：{err_msg[:200]}",
                code="CORE_CRASHED",
                status_code=502,
            )
        try:
            data = json.loads(stdout)
        except json.JSONDecodeError as exc:
            raise CoreExecutionError(
                "Headless 繪圖核心回傳無效 JSON",
                code="CORE_INVALID_OUTPUT",
                status_code=502,
            ) from exc
        return data, elapsed_ms

    def get_schema(self) -> dict:
        data, _ = self.invoke({"action": "schema"})
        if not data.get("ok"):
            raise CoreExecutionError("無法取得命令 Schema", code="SCHEMA_ERROR", status_code=502)
        return data

    def validate_document(self, document: dict) -> dict:
        data, _ = self.invoke({"action": "validate", "document": document})
        return data

    def dispatch_commands(self, document: dict, commands: list[dict], provenance: str = "ai_candidate", seed: str | None = None) -> tuple[dict, float]:
        return self.invoke({
            "action": "dispatch",
            "document": document,
            "commands": commands,
            "provenance": provenance, "seed": seed,
        })
