"""Application service coordinating Profile Studio persistence, revisions, and AI Command Bridge."""
import json
from pathlib import Path

from .core_runner import HeadlessCoreRunner
from .flow import Flow, compile_flow
from .repository import ProfileRepository
from .rule import (
    ConflictError,
    CoreExecutionError,
    clean_name,
    clean_note,
    clean_thumbnail,
    new_etag,
    new_id,
    request_fingerprint,
    safe_json_dumps,
    summarize_document,
    utc_now,
)


def _format_drawing(row: dict, include_doc: bool = True) -> dict:
    out = {
        "id": row["id"],
        "projectId": row["project_id"],
        "projectName": row.get("project_name", ""),
        "techTag": row.get("tech_tag", ""),
        "name": row["name"],
        "currentRevNum": row["current_rev_num"],
        "workingEtag": row["working_etag"],
        "thumbnailSvg": row.get("thumbnail_svg", ""),
        "nodeCount": row["node_count"],
        "artboardCount": row["artboard_count"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }
    if include_doc and "working_json" in row:
        out["document"] = json.loads(row["working_json"])
    return out


def _format_project(row: dict) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "description": row["description"],
        "techTag": row["tech_tag"],
        "drawingCount": row.get("drawing_count", 0),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def _format_revision(row: dict, include_doc: bool = False) -> dict:
    out = {
        "id": row["id"],
        "drawingId": row["drawing_id"],
        "revNum": row["rev_num"],
        "note": row["note"],
        "thumbnailSvg": row.get("thumbnail_svg", ""),
        "createdAt": row["created_at"],
    }
    if include_doc and "snapshot_json" in row:
        out["document"] = json.loads(row["snapshot_json"])
    return out


class ProfileService:
    def __init__(self, db_path: Path, runner: HeadlessCoreRunner | None = None):
        self.repo = ProfileRepository(db_path)
        self.runner = runner or HeadlessCoreRunner()

    def health_check(self) -> None:
        self.repo.ping()

    def get_command_schema(self) -> dict:
        return self.runner.get_schema()

    def list_projects(self, owner: str) -> list[dict]:
        return [_format_project(r) for r in self.repo.list_projects(owner)]

    def create_project(self, owner: str, name: str, description: str = "", tech_tag: str = "") -> dict:
        now = utc_now()
        row = {
            "id": new_id("proj"),
            "owner": owner,
            "name": clean_name(name, "未命名專案"),
            "description": clean_note(description, 400),
            "tech_tag": clean_note(tech_tag, 60),
            "created_at": now,
            "updated_at": now,
        }
        return _format_project(self.repo.create_project(row))

    def update_project(self, owner: str, project_id: str, name: str, description: str = "", tech_tag: str = "") -> dict:
        updated = self.repo.update_project(
            owner, project_id, clean_name(name, "未命名專案"), clean_note(description, 400), clean_note(tech_tag, 60), utc_now(),
        )
        if not updated:
            raise LookupError("project not found")
        return _format_project(updated)

    def delete_project(self, owner: str, project_id: str) -> None:
        if not self.repo.delete_project(owner, project_id):
            raise LookupError("project not found")

    def list_drawings(self, owner: str, project_id: str | None = None, query: str = "") -> list[dict]:
        rows = self.repo.list_drawings(owner, project_id=project_id, query=query.strip())
        return [_format_drawing(r, include_doc=False) for r in rows]

    def get_drawing(self, owner: str, drawing_id: str) -> dict:
        row = self.repo.get_drawing(owner, drawing_id)
        if not row:
            raise LookupError("drawing not found")
        return _format_drawing(row, include_doc=True)

    def _validate_doc(self, document: dict) -> dict:
        res = self.runner.validate_document(document)
        if not res.get("ok") or not res.get("document"):
            errs = "；".join(res.get("errors") or ["文件結構驗證失敗"])
            raise CoreExecutionError(errs, code="INVALID_DOCUMENT", status_code=422)
        return res["document"]

    def create_drawing(self, owner: str, project_id: str, name: str, document: dict, thumbnail_svg: str = "", note: str = "") -> dict:
        if not self.repo.get_project(owner, project_id):
            raise LookupError("project not found")
        valid_doc = self._validate_doc(document)
        doc_name = clean_name(name, valid_doc.get("name") or "Untitled_Profile")
        valid_doc["name"] = doc_name
        now = utc_now()
        drawing_id = new_id("drw")
        etag = new_etag()
        thumb = clean_thumbnail(thumbnail_svg)
        node_count, ab_count = summarize_document(valid_doc)
        doc_json = safe_json_dumps(valid_doc)
        drawing = {
            "id": drawing_id, "project_id": project_id, "owner": owner, "name": doc_name,
            "current_rev_num": 1, "working_etag": etag, "working_json": doc_json,
            "thumbnail_svg": thumb, "node_count": node_count, "artboard_count": ab_count,
            "created_at": now, "updated_at": now,
        }
        revision = {
            "id": new_id("rev"), "drawing_id": drawing_id, "owner": owner, "rev_num": 1,
            "note": clean_note(note) or "初始版本", "snapshot_json": doc_json,
            "thumbnail_svg": thumb, "request_id": None, "request_hash": "", "is_frozen": 0, "created_at": now,
        }
        return _format_drawing(self.repo.create_drawing_with_initial_rev(drawing, revision), include_doc=True)

    def save_working(self, owner: str, drawing_id: str, expected_etag: str, document: dict, name: str | None = None, thumbnail_svg: str = "") -> dict:
        existing = self.repo.get_drawing(owner, drawing_id)
        if not existing:
            raise LookupError("drawing not found")
        valid_doc = self._validate_doc(document)
        doc_name = clean_name(name or valid_doc.get("name") or existing["name"], existing["name"])
        valid_doc["name"] = doc_name
        node_count, ab_count = summarize_document(valid_doc)
        fields = {
            "name": doc_name, "working_etag": new_etag(), "working_json": safe_json_dumps(valid_doc),
            "thumbnail_svg": clean_thumbnail(thumbnail_svg) or existing.get("thumbnail_svg", ""),
            "node_count": node_count, "artboard_count": ab_count, "updated_at": utc_now(),
        }
        ok, row = self.repo.update_drawing_working(owner, drawing_id, expected_etag, fields)
        if not ok:
            if not row:
                raise LookupError("drawing not found")
            raise ConflictError("此圖面已在其他分頁或裝置更新，請先比較或另存副本", _format_drawing(row, include_doc=True))
        return _format_drawing(row, include_doc=True)  # type: ignore[arg-type]

    def delete_drawing(self, owner: str, drawing_id: str) -> None:
        if not self.repo.delete_drawing(owner, drawing_id):
            raise LookupError("drawing not found")

    def list_revisions(self, owner: str, drawing_id: str) -> list[dict]:
        if not self.repo.get_drawing(owner, drawing_id):
            raise LookupError("drawing not found")
        return [_format_revision(r, include_doc=False) for r in self.repo.list_revisions(owner, drawing_id)]

    def get_revision(self, owner: str, drawing_id: str, rev_num: int) -> dict:
        row = self.repo.get_revision(owner, drawing_id, rev_num)
        if not row:
            raise LookupError("revision not found")
        return _format_revision(row, include_doc=True)

    def create_revision(
        self, owner: str, drawing_id: str, expected_etag: str, document: dict | None,
        note: str = "", thumbnail_svg: str = "", request_id: str | None = None,
        _fingerprint_action: str = "create_revision", _fingerprint_extra: object = None,
    ) -> dict:
        existing = self.repo.get_drawing(owner, drawing_id)
        if not existing:
            raise LookupError("drawing not found")
        valid_doc = self._validate_doc(document) if document is not None else json.loads(existing["working_json"])
        req_hash = request_fingerprint(
            _fingerprint_action,
            {"expectedEtag": expected_etag, "note": clean_note(note), "extra": _fingerprint_extra, "document": valid_doc},
        ) if request_id else ""
        if request_id:
            dup = self.repo.find_revision_by_request(owner, drawing_id, request_id)
            if dup:
                stored_hash = dup.get("request_hash") or ""
                if stored_hash and stored_hash != req_hash:
                    raise CoreExecutionError("requestId 已被用於不同內容的請求，請使用新的 requestId", code="REQUEST_ID_CONFLICT", status_code=409)
                return {"revision": _format_revision(dup), "drawing": _format_drawing(existing, include_doc=True)}
        doc_json = safe_json_dumps(valid_doc)
        node_count, ab_count = summarize_document(valid_doc)
        now = utc_now()
        next_rev = int(existing["current_rev_num"]) + 1
        thumb = clean_thumbnail(thumbnail_svg) or existing.get("thumbnail_svg", "")
        revision = {
            "id": new_id("rev"), "drawing_id": drawing_id, "owner": owner, "rev_num": next_rev,
            "note": clean_note(note), "snapshot_json": doc_json, "thumbnail_svg": thumb,
            "request_id": clean_note(request_id, 80) or None, "request_hash": req_hash, "is_frozen": 0, "created_at": now,
        }
        patch = {
            "working_etag": new_etag(), "working_json": doc_json, "thumbnail_svg": thumb,
            "node_count": node_count, "artboard_count": ab_count, "updated_at": now,
        }
        ok, res = self.repo.commit_new_revision(owner, drawing_id, expected_etag, revision, patch)
        if not ok:
            raise ConflictError("建立新版本時偵測到版本衝突，請先確認最新內容", _format_drawing(res, include_doc=True))  # type: ignore[arg-type]
        refreshed = self.repo.get_drawing(owner, drawing_id)
        return {"revision": _format_revision(res), "drawing": _format_drawing(refreshed, include_doc=True)}  # type: ignore[arg-type]

    def restore_revision(self, owner: str, drawing_id: str, rev_num: int, expected_etag: str, note: str = "", request_id: str | None = None) -> dict:
        target = self.repo.get_revision(owner, drawing_id, rev_num)
        if not target:
            raise LookupError("revision not found")
        snapshot = json.loads(target["snapshot_json"])
        restore_note = clean_note(note) or f"從 v{rev_num} 快照回溯建立"
        return self.create_revision(
            owner, drawing_id, expected_etag, snapshot, note=restore_note,
            thumbnail_svg=target.get("thumbnail_svg", ""), request_id=request_id,
            _fingerprint_action="restore_revision", _fingerprint_extra={"revNum": rev_num},
        )

    def submit_flow(self, owner: str, drawing_id: str, base_etag: str, flow: Flow, request_id: str | None) -> dict:
        commands = compile_flow(flow)
        if "reference" in flow.groups and flow.pin:
            commands.append(self.repo.flow_reference(owner, flow.pin.id, flow.pin.version))
        return self.submit_commands(owner, drawing_id, base_etag, commands, request_id,
                                    flow=flow.model_dump(exclude_none=True))

    def submit_commands(self, owner: str, drawing_id: str, base_etag: str, commands: list[dict],
                        request_id: str | None = None, *, flow: dict | None = None) -> dict:
        existing = self.repo.get_drawing(owner, drawing_id)
        if not existing:
            raise LookupError("drawing not found")
        self.repo.verify_candidate_modules(owner, commands)
        payload = {"baseEtag": base_etag, "commands": commands}
        if flow:
            payload["flow"] = flow
        req_hash = request_fingerprint("submit_commands", payload) if request_id else ""
        if request_id:
            dup = self.repo.find_candidate_by_request(owner, drawing_id, request_id)
            if dup:
                stored_hash = dup.get("request_hash") or ""
                if stored_hash and stored_hash != req_hash:
                    raise CoreExecutionError("requestId 已被用於不同命令批次，請使用新的 requestId", code="REQUEST_ID_CONFLICT", status_code=409)
                return self._format_candidate(dup, elapsed_ms=0.0, deduplicated=True)
        if existing["working_etag"] != base_etag:
            raise ConflictError("基準版本已過期，請重新讀取最新圖面後再提交候選", _format_drawing(existing, include_doc=False))
        base_doc = json.loads(existing["working_json"])
        seed = request_id if request_id and request_id.startswith("studio-") and request_id[7:].isalnum() else None
        core_res, elapsed_ms = self.runner.dispatch_commands(
            base_doc, commands, provenance="ai_candidate", **({"seed": seed} if seed else {})
        )
        if not core_res.get("ok"):
            err = core_res.get("error") or {}
            raise CoreExecutionError(
                err.get("reason") or "命令批次驗證失敗",
                code=err.get("code") or "INVALID_COMMAND",
                payload=err,
                status_code=422,
            )
        if flow:
            core_res["summary"]["flow"] = flow
        cand = {
            "id": new_id("cand"), "drawing_id": drawing_id, "owner": owner, "base_etag": base_etag,
            "request_id": clean_note(request_id, 80) or None, "request_hash": req_hash,
            "commands_json": safe_json_dumps(commands),
            "candidate_json": safe_json_dumps(core_res["document"]),
            "summary_json": safe_json_dumps(core_res["summary"]),
            "status": "pending", "created_at": utc_now(),
        }
        self.repo.insert_candidate(cand)
        return self._format_candidate(cand, elapsed_ms=elapsed_ms, deduplicated=False)

    def list_candidates(self, owner: str, drawing_id: str) -> list[dict]:
        if not self.repo.get_drawing(owner, drawing_id):
            raise LookupError("drawing not found")
        rows = self.repo.list_candidates(owner, drawing_id)
        return [
            {
                "id": r["id"], "drawingId": r["drawing_id"], "baseEtag": r["base_etag"],
                "summary": {k: v for k, v in json.loads(r["summary_json"]).items() if k != "flow"},
                "status": r["status"], "createdAt": r["created_at"],
            }
            for r in rows
        ]

    def get_candidate(self, owner: str, drawing_id: str, candidate_id: str) -> dict:
        cand = self.repo.get_candidate(owner, drawing_id, candidate_id)
        if not cand:
            raise LookupError("candidate not found")
        if cand["status"] == "pending":
            self.repo.verify_candidate_modules(owner, json.loads(cand["commands_json"]))
        return self._format_candidate(cand, elapsed_ms=0.0, deduplicated=False)

    def apply_candidate(self, owner: str, drawing_id: str, candidate_id: str, expected_etag: str) -> dict:
        cand = self.repo.get_candidate(owner, drawing_id, candidate_id)
        if not cand:
            raise LookupError("candidate not found")
        cand_doc = self._validate_doc(json.loads(cand["candidate_json"]))
        existing = self.repo.get_drawing(owner, drawing_id)
        if not existing:
            raise LookupError("drawing not found")
        doc_name = clean_name(cand_doc.get("name") or existing["name"], existing["name"])
        cand_doc["name"] = doc_name
        node_count, ab_count = summarize_document(cand_doc)
        fields = {
            "name": doc_name, "working_etag": new_etag(), "working_json": safe_json_dumps(cand_doc),
            "thumbnail_svg": "",
            "node_count": node_count, "artboard_count": ab_count, "updated_at": utc_now(),
        }
        status, row = self.repo.apply_candidate_atomic(owner, drawing_id, candidate_id, expected_etag, fields)
        if status == "not_found":
            raise LookupError("candidate not found")
        if status == "not_pending":
            raise CoreExecutionError("此候選已被處理，無法重複套用", code="CANDIDATE_NOT_PENDING", status_code=409)
        if status == "conflict":
            raise ConflictError("圖面已更新，此候選基準已過期，請重新產生或比對", _format_drawing(row, include_doc=False))  # type: ignore[arg-type]
        return {"drawing": _format_drawing(row, include_doc=True), "candidateId": candidate_id, "status": "applied"}  # type: ignore[arg-type]

    def discard_candidate(self, owner: str, drawing_id: str, candidate_id: str) -> None:
        cand = self.repo.get_candidate(owner, drawing_id, candidate_id)
        if not cand:
            raise LookupError("candidate not found")
        if not self.repo.discard_pending_candidate(owner, drawing_id, candidate_id):
            current = self.repo.get_candidate(owner, drawing_id, candidate_id)
            if current and current["status"] == "discarded":
                return
            raise CoreExecutionError("此候選已被處理，無法捨棄", code="CANDIDATE_NOT_PENDING", status_code=409)

    @staticmethod
    def _format_candidate(row: dict, elapsed_ms: float, deduplicated: bool) -> dict:
        return {
            "id": row["id"], "drawingId": row["drawing_id"], "baseEtag": row["base_etag"],
            "status": row["status"], "summary": json.loads(row["summary_json"]),
            "document": json.loads(row["candidate_json"]),
            "createdAt": row["created_at"], "coreElapsedMs": elapsed_ms, "deduplicated": deduplicated,
        }
