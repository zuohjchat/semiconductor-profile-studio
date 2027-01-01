"""Application service for Phase 2 Wave 2 templates, Site Public Gallery, Process Modules, and PPTX export."""
from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

from .knowledge_repository import KnowledgeRepository, compute_upgrade_preview
from .pptx_exporter import export_document_to_pptx
from .rule import (
    CoreExecutionError,
    clean_name,
    clean_note,
    clean_thumbnail,
    new_id,
    safe_json_dumps,
    summarize_document,
    utc_now,
)
from .sanitizer import public_module, public_text, sanitize_for_public_publish
from .service import ProfileService


def _public_metadata(row):
    if row["scope"] == "site":
        for key in ("name", "description", "tech_tag", "category"):
            if key in row:
                row[key] = public_text(row[key])
        row["thumbnail_svg"] = ""
    return row


def _format_template(row: dict[str, Any], include_doc: bool = False) -> dict[str, Any]:
    row = _public_metadata(row.copy())
    out = {
        "id": row["id"],
        "scope": row["scope"],
        "name": row["name"],
        "description": row["description"],
        "techTag": row["tech_tag"],
        "category": row["category"],
        "thumbnailSvg": row.get("thumbnail_svg", ""),
        "nodeCount": row["node_count"],
        "artboardCount": row["artboard_count"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }
    if include_doc and "snapshot_json" in row:
        out["document"] = json.loads(row["snapshot_json"])
        if row["scope"] == "site":
            out["document"] = sanitize_for_public_publish(out["document"])["sanitizedDocument"]
    return out


def _format_module(row: dict[str, Any], versions: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    row = _public_metadata(row.copy())
    out = {
        "id": row["id"],
        "scope": row["scope"],
        "name": row["name"],
        "description": row["description"],
        "techTag": row["tech_tag"],
        "status": row["status"],
        "latestVerNum": row["latest_ver_num"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }
    if versions is not None:
        out["versions"] = [
            {
                "id": v["id"],
                "verNum": v["ver_num"],
                "note": v["note"],
                "paramsSchema": json.loads(v["params_schema_json"]),
                "defaults": json.loads(v["defaults_json"]),
                "nodes": json.loads(v["nodes_json"]),
                "bindings": json.loads(v["bindings_json"]),
                "thumbnailSvg": v.get("thumbnail_svg", ""),
                "createdAt": v["created_at"],
            }
            for v in versions
        ]
        if row["scope"] == "site":
            out["versions"] = [public_module(v) for v in out["versions"]]
    return out


def _site_version(ver):
    clean = public_module({
        "nodes": json.loads(ver["nodes_json"]), "bindings": json.loads(ver["bindings_json"]),
        "paramsSchema": json.loads(ver["params_schema_json"]), "defaults": json.loads(ver["defaults_json"]),
    })
    if not clean["nodes"]:
        raise CoreExecutionError("站台模組至少需包含一個可見且有 ID 的物件", status_code=422)
    return {**ver, "nodes_json": safe_json_dumps(clean["nodes"]),
            "bindings_json": safe_json_dumps(clean["bindings"]),
            "params_schema_json": safe_json_dumps(clean["paramsSchema"]),
            "defaults_json": safe_json_dumps(clean["defaults"]),
            "thumbnail_svg": "", "note": public_text(ver["note"])}


class KnowledgeService:
    def __init__(self, db_path: Path, profile_service: ProfileService):
        self.repo = KnowledgeRepository(db_path)
        self.profile = profile_service

    # ---------- Templates & Public Gallery ----------

    def list_templates(self, owner: str, scope: str = "all", query: str = "") -> list[dict]:
        return [_format_template(r, include_doc=False) for r in self.repo.list_templates(owner, scope=scope, query=query.strip())]

    def get_template(self, owner: str, template_id: str) -> dict:
        row = self.repo.get_template(owner, template_id)
        if not row:
            raise LookupError("template not found")
        return _format_template(row, include_doc=True)

    def preview_public_publish(
        self, owner: str, document: dict | None, drawing_id: str | None = None,
        artboard_ids: list[str] | None = None, public_name: str | None = None,
    ) -> dict:
        source_doc = document
        if drawing_id:
            drw = self.profile.get_drawing(owner, drawing_id)
            source_doc = drw["document"]
        if not source_doc:
            raise CoreExecutionError("請提供要發布的文件或圖面 ID", code="INVALID_DOCUMENT", status_code=422)
        valid_doc = self.profile._validate_doc(source_doc)
        try:
            return sanitize_for_public_publish(valid_doc, selected_artboard_ids=artboard_ids, public_name=public_name)
        except ValueError as exc:
            raise CoreExecutionError(str(exc), code="PUBLISH_INVALID", status_code=422) from exc

    def create_template(
        self, owner: str, scope: str, name: str, document: dict | None,
        drawing_id: str | None = None, description: str = "", tech_tag: str = "",
        category: str = "general", thumbnail_svg: str = "", artboard_ids: list[str] | None = None,
        expected_preview_hash: str | None = None,
    ) -> dict:
        if scope not in ("personal", "site"):
            raise CoreExecutionError("無效的範本範圍 (personal | site)", code="INVALID_SCOPE", status_code=422)
        source_rev_num: int | None = None
        source_doc = document
        if drawing_id:
            drw = self.profile.get_drawing(owner, drawing_id)
            source_doc = drw["document"]
            source_rev_num = drw["currentRevNum"]
        if not source_doc:
            raise CoreExecutionError("缺少文件內容", code="INVALID_DOCUMENT", status_code=422)

        valid_doc = self.profile._validate_doc(source_doc)
        if scope == "site":
            preview = sanitize_for_public_publish(valid_doc, selected_artboard_ids=artboard_ids, public_name=name)
            if expected_preview_hash and preview["previewHash"] != expected_preview_hash:
                raise CoreExecutionError(
                    "圖面內容在預覽後已變更，請重新產生發布預覽再確認上架",
                    code="PREVIEW_STALE",
                    status_code=409,
                )
            final_doc = self.profile._validate_doc(preview["sanitizedDocument"])
            if drawing_id:
                self.profile.repo.freeze_current_revision(owner, drawing_id)
        else:
            final_doc = copy.deepcopy(valid_doc)
            final_doc["name"] = clean_name(name, valid_doc.get("name") or "My_Template")

        node_count, ab_count = summarize_document(final_doc)
        now = utc_now()
        row = {
            "id": new_id("tpl"),
            "owner": owner,
            "scope": scope,
            "name": clean_name(name, final_doc["name"]),
            "description": clean_note(description, 400),
            "tech_tag": clean_note(tech_tag, 60),
            "category": clean_note(category, 40) or "general",
            "snapshot_json": safe_json_dumps(final_doc),
            "thumbnail_svg": clean_thumbnail(thumbnail_svg) if scope == "personal" else "",
            "source_drawing_id": drawing_id if scope == "personal" else None,
            "source_rev_num": source_rev_num,
            "node_count": node_count,
            "artboard_count": ab_count,
            "created_at": now,
            "updated_at": now,
        }
        self.repo.insert_template(_public_metadata(row))
        return _format_template(row, include_doc=True)

    def clone_template(self, owner: str, template_id: str, project_id: str | None = None, name: str | None = None) -> dict:
        row = self.repo.get_template(owner, template_id)
        if not row:
            raise LookupError("template not found")
        row = _public_metadata(row)
        cloned_doc = _format_template(row, include_doc=True)["document"]
        cloned_doc["id"] = new_id("doc")
        cloned_doc["name"] = clean_name(name or f"{row['name']}_Copy", row["name"])
        cloned_doc["updatedAt"] = utc_now()
        if project_id:
            return self.profile.create_drawing(
                owner, project_id, cloned_doc["name"], cloned_doc,
                thumbnail_svg=row.get("thumbnail_svg", ""), note=f"由範本「{row['name']}」Clone 建立",
            )
        return {"templateId": template_id, "document": cloned_doc, "name": cloned_doc["name"]}

    def delete_template(self, owner: str, template_id: str) -> None:
        if not self.repo.delete_template(owner, template_id):
            raise LookupError("template not found")

    # ---------- Versioned Process Modules ----------

    def list_modules(self, owner: str, include_delisted: bool = False, query: str = "") -> list[dict]:
        rows = self.repo.list_modules(owner, include_delisted=include_delisted, query=query.strip())
        return [_format_module(r, versions=self.repo.list_module_versions(r["id"])) for r in rows]

    def get_module(self, owner: str, module_id: str) -> dict:
        row = self.repo.get_module(owner, module_id)
        if not row:
            raise LookupError("module not found")
        return _format_module(row, versions=self.repo.list_module_versions(module_id))

    def create_module(
        self, owner: str, name: str, nodes: list[dict], bindings: list[dict] | None = None,
        params_schema: dict | None = None, defaults: dict | None = None,
        scope: str = "personal", description: str = "", tech_tag: str = "", note: str = "", thumbnail_svg: str = "",
    ) -> dict:
        if not nodes:
            raise CoreExecutionError("共用模組至少需包含 1 個物件", code="EMPTY_MODULE", status_code=422)
        now = utc_now()
        mod_id = new_id("mod")
        mod = {
            "id": mod_id, "owner": owner, "scope": scope if scope in ("personal", "site") else "personal",
            "name": clean_name(name, "Untitled_Module"), "description": clean_note(description, 400),
            "tech_tag": clean_note(tech_tag, 60), "status": "active", "latest_ver_num": 1,
            "created_at": now, "updated_at": now,
        }
        ver = {
            "id": new_id("mver"), "module_id": mod_id, "owner": owner, "ver_num": 1,
            "note": clean_note(note) or "初始模組版本 v1",
            "params_schema_json": safe_json_dumps(params_schema or {}),
            "defaults_json": safe_json_dumps(defaults or {}),
            "nodes_json": safe_json_dumps(nodes),
            "bindings_json": safe_json_dumps(bindings or []),
            "thumbnail_svg": clean_thumbnail(thumbnail_svg) if scope != "site" else "", "created_at": now,
        }
        self.repo.create_module(_public_metadata(mod), _site_version(ver) if scope == "site" else ver)
        return self.get_module(owner, mod_id)

    def add_module_version(
        self, owner: str, module_id: str, nodes: list[dict], bindings: list[dict] | None = None,
        params_schema: dict | None = None, defaults: dict | None = None, note: str = "", thumbnail_svg: str = "",
    ) -> dict:
        if not nodes:
            raise CoreExecutionError("模組新版本至少需包含 1 個物件", code="EMPTY_MODULE", status_code=422)
        mod = self.repo.get_module(owner, module_id)
        if not mod or mod["owner"] != owner:
            raise LookupError("module not found")
        site = mod["scope"] == "site"
        now = utc_now()
        ver = {
            "id": new_id("mver"), "module_id": module_id, "owner": owner, "ver_num": 0,
            "note": clean_note(note),
            "params_schema_json": safe_json_dumps(params_schema or {}),
            "defaults_json": safe_json_dumps(defaults or {}),
            "nodes_json": safe_json_dumps(nodes),
            "bindings_json": safe_json_dumps(bindings or []),
            "thumbnail_svg": "" if site else clean_thumbnail(thumbnail_svg), "created_at": now,
        }
        added = self.repo.add_module_version(owner, module_id, _site_version(ver) if site else ver, now)
        if not added:
            raise LookupError("module not found")
        return self.get_module(owner, module_id)

    def delist_module(self, owner: str, module_id: str) -> None:
        if not self.repo.delist_module(owner, module_id, utc_now()):
            raise LookupError("module not found")

    def preview_module_upgrade(
        self, owner: str, module_id: str, target_ver_num: int,
        document: dict | None = None, drawing_id: str | None = None, instance_id: str | None = None,
    ) -> dict:
        mod = self.repo.get_module(owner, module_id)
        if not mod:
            raise LookupError("module not found")
        if mod["status"] != "active":
            raise CoreExecutionError("此模組已下架，禁止升級建立新引用（舊圖仍可重現既有版本）", code="MODULE_DELISTED", status_code=409)
        target_ver = self.repo.get_module_version(module_id, target_ver_num)
        if not target_ver:
            raise LookupError("module version not found")
        doc = document
        if drawing_id:
            doc = self.profile.get_drawing(owner, drawing_id)["document"]
        if not doc:
            raise CoreExecutionError("請提供文件內容或圖面 ID", code="INVALID_DOCUMENT", status_code=422)
        all_vers = {int(v["ver_num"]): v for v in self.repo.list_module_versions(module_id)}
        return compute_upgrade_preview(doc, module_id, target_ver, all_vers, instance_id=instance_id)

    # ---------- Authorized Search & Native PPTX Export ----------

    def search_knowledge(self, owner: str, query: str = "") -> dict:
        q = query.strip()
        return {
            "drawings": self.profile.list_drawings(owner, query=q)[:20],
            "templates": self.list_templates(owner, scope="all", query=q)[:20],
            "modules": self.list_modules(owner, include_delisted=False, query=q)[:20],
        }

    def export_pptx(self, owner: str, document: dict | None = None, drawing_id: str | None = None, artboard_ids: list[str] | None = None) -> tuple[bytes, str, dict]:
        doc = document
        if drawing_id:
            doc = self.profile.get_drawing(owner, drawing_id)["document"]
        if not doc:
            raise CoreExecutionError("缺少要匯出的圖面內容", code="INVALID_DOCUMENT", status_code=422)
        valid_doc = self.profile._validate_doc(doc)
        try:
            pptx_bytes, meta = export_document_to_pptx(valid_doc, artboard_ids=artboard_ids)
        except ValueError as exc:
            raise CoreExecutionError(str(exc), code="EXPORT_ERROR", status_code=422) from exc
        filename = clean_name(valid_doc.get("name") or "Profile_Studio", "Profile_Studio") + ".pptx"
        return pptx_bytes, filename, meta
