"""Pure domain rules and validation helpers for Profile Studio storage & Bridge."""
from datetime import datetime, timezone
import hashlib
import json
import secrets


class ConflictError(Exception):
    """Raised when optimistic concurrency (working_etag) mismatches."""
    def __init__(self, detail: str, current: dict):
        super().__init__(detail)
        self.detail = detail
        self.current = current


class CoreExecutionError(Exception):
    """Raised when the headless TypeScript core rejects a command or fails."""
    def __init__(self, detail: str, code: str = "CORE_ERROR", payload: dict | None = None, status_code: int = 400):
        super().__init__(detail)
        self.detail = detail
        self.code = code
        self.payload = payload or {}
        self.status_code = status_code


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id(prefix: str) -> str:
    return f"{prefix}_{secrets.token_hex(6)}"


def new_etag() -> str:
    return secrets.token_hex(12)


def clean_name(raw: str, fallback: str = "Untitled", max_len: int = 120) -> str:
    text = (raw or "").strip()
    if not text:
        return fallback
    return text[:max_len]


def clean_note(raw: str | None, max_len: int = 240) -> str:
    return (raw or "").strip()[:max_len]


def clean_thumbnail(raw: str | None, max_bytes: int = 120_000) -> str:
    text = (raw or "").strip()
    if not text:
        return ""
    if len(text.encode("utf-8")) > max_bytes:
        return ""
    lower = text.lower()
    if "<script" in lower or "javascript:" in lower or "onload=" in lower:
        return ""
    return text


def summarize_document(doc: dict) -> tuple[int, int]:
    nodes = doc.get("nodes")
    artboards = doc.get("artboards")
    node_count = len(nodes) if isinstance(nodes, dict) else 0
    ab_count = len(artboards) if isinstance(artboards, list) else 0
    return node_count, ab_count


def safe_json_dumps(obj: object) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def request_fingerprint(action: str, payload: object) -> str:
    canonical = json.dumps({"action": action, "payload": payload}, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()
