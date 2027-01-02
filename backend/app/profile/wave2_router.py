"""FastAPI router for Phase 2 Wave 2: templates, public gallery, modules, knowledge search, and PPTX export."""
from __future__ import annotations

import base64
import json
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

from .. import identity
from .flow_table_import import parse_flow_table_bytes
from .knowledge_service import KnowledgeService
from .pptx_comparison import build_comparison_pptx
from .semantic_cards import resolve_source, search
from .rule import ConflictError, CoreExecutionError


class PublishPreviewPayload(BaseModel):
    drawingId: str | None = None
    document: dict | None = None
    artboardIds: list[str] | None = None
    publicName: str | None = None


class CreateTemplatePayload(BaseModel):
    scope: str = Field(default="personal")
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=400)
    techTag: str = Field(default="", max_length=60)
    category: str = Field(default="general", max_length=40)
    drawingId: str | None = None
    document: dict | None = None
    artboardIds: list[str] | None = None
    thumbnailSvg: str = ""
    expectedPreviewHash: str | None = None


class CloneTemplatePayload(BaseModel):
    projectId: str | None = None
    name: str | None = Field(default=None, max_length=120)


class CreateModulePayload(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    scope: str = Field(default="personal")
    description: str = Field(default="", max_length=400)
    techTag: str = Field(default="", max_length=60)
    note: str = Field(default="", max_length=240)
    paramsSchema: dict = Field(default_factory=dict)
    defaults: dict = Field(default_factory=dict)
    nodes: list[dict] = Field(min_length=1)
    bindings: list[dict] = Field(default_factory=list)
    thumbnailSvg: str = ""


class AddModuleVersionPayload(BaseModel):
    note: str = Field(default="", max_length=240)
    paramsSchema: dict = Field(default_factory=dict)
    defaults: dict = Field(default_factory=dict)
    nodes: list[dict] = Field(min_length=1)
    bindings: list[dict] = Field(default_factory=list)
    thumbnailSvg: str = ""


class UpgradePreviewPayload(BaseModel):
    targetVerNum: int = Field(ge=1)
    drawingId: str | None = None
    document: dict | None = None
    instanceId: str | None = None


class ExportPptxPayload(BaseModel):
    drawingId: str | None = None
    document: dict | None = None
    artboardIds: list[str] | None = None


class ExportComparisonPptxPayload(BaseModel):
    docName: str = Field(default="Profile_Comparison", max_length=160)
    pubStyle: str = Field(default="corporate", max_length=32)
    artboardWidth: float = Field(default=840.0, gt=0)
    artboardHeight: float = Field(default=520.0, gt=0)
    calibrated: bool = False
    report: dict


class FlowTableParsePayload(BaseModel):
    filename: str = Field(..., min_length=1, max_length=200)
    contentBase64: str = Field(..., min_length=1)
    sheet: str | None = None
    columnMap: dict[str, int] | None = None


def _owner(request: Request) -> str:
    user = getattr(request.state, "user", None)
    if not user or not user.get("owner"):
        raise HTTPException(401, "請重新登入")
    return user["owner"]


def _wrap(fn):
    try:
        return fn()
    except ConflictError as exc:
        return JSONResponse({"detail": exc.detail, "code": "VERSION_CONFLICT", "current": exc.current}, status_code=409)
    except CoreExecutionError as exc:
        return JSONResponse({"detail": exc.detail, "code": exc.code, "error": exc.payload}, status_code=exc.status_code)


def _mount_template_routes(router: APIRouter, svc: KnowledgeService, read_g, write_g) -> None:
    @router.get("/templates", dependencies=read_g)
    def list_templates(request: Request, scope: str = Query(default="all"), q: str = Query(default="")):
        return {"items": svc.list_templates(_owner(request), scope=scope, query=q)}

    @router.post("/templates/publish-preview", dependencies=write_g)
    def publish_preview(request: Request, body: PublishPreviewPayload):
        return _wrap(lambda: svc.preview_public_publish(
            _owner(request), body.document, body.drawingId, body.artboardIds, body.publicName,
        ))

    @router.post("/templates", dependencies=write_g, status_code=201)
    def create_template(request: Request, body: CreateTemplatePayload):
        return _wrap(lambda: svc.create_template(
            _owner(request), body.scope, body.name, body.document, body.drawingId,
            body.description, body.techTag, body.category, body.thumbnailSvg,
            body.artboardIds, body.expectedPreviewHash,
        ))

    @router.get("/templates/{template_id}", dependencies=read_g)
    def get_template(request: Request, template_id: str):
        return svc.get_template(_owner(request), template_id)

    @router.post("/templates/{template_id}/clone", dependencies=write_g, status_code=201)
    def clone_template(request: Request, template_id: str, body: CloneTemplatePayload):
        return _wrap(lambda: svc.clone_template(_owner(request), template_id, body.projectId, body.name))

    @router.delete("/templates/{template_id}", dependencies=write_g)
    def delete_template(request: Request, template_id: str):
        svc.delete_template(_owner(request), template_id)
        return {"ok": True}


def _mount_module_routes(router: APIRouter, svc: KnowledgeService, read_g, write_g) -> None:
    @router.get("/modules", dependencies=read_g)
    def list_modules(request: Request, include_delisted: bool = Query(default=False), q: str = Query(default="")):
        return {"items": svc.list_modules(_owner(request), include_delisted=include_delisted, query=q)}

    @router.post("/modules", dependencies=write_g, status_code=201)
    def create_module(request: Request, body: CreateModulePayload):
        return _wrap(lambda: svc.create_module(
            _owner(request), body.name, body.nodes, body.bindings, body.paramsSchema,
            body.defaults, body.scope, body.description, body.techTag, body.note, body.thumbnailSvg,
        ))

    @router.get("/modules/{module_id}", dependencies=read_g)
    def get_module(request: Request, module_id: str):
        return svc.get_module(_owner(request), module_id)

    @router.post("/modules/{module_id}/versions", dependencies=write_g, status_code=201)
    def add_module_version(request: Request, module_id: str, body: AddModuleVersionPayload):
        return _wrap(lambda: svc.add_module_version(
            _owner(request), module_id, body.nodes, body.bindings,
            body.paramsSchema, body.defaults, body.note, body.thumbnailSvg,
        ))

    @router.post("/modules/{module_id}/delist", dependencies=write_g)
    def delist_module(request: Request, module_id: str):
        svc.delist_module(_owner(request), module_id)
        return {"ok": True}

    @router.post("/modules/{module_id}/upgrade-preview", dependencies=read_g)
    def upgrade_preview(request: Request, module_id: str, body: UpgradePreviewPayload):
        return _wrap(lambda: svc.preview_module_upgrade(
            _owner(request), module_id, body.targetVerNum, body.document, body.drawingId, body.instanceId,
        ))


def build_wave2_router(svc: KnowledgeService) -> APIRouter:
    router = APIRouter(prefix="/api/profile", tags=["profile-wave2"])
    read_g = [Depends(identity.require("profile:read"))]
    write_g = [Depends(identity.require("profile:write"))]

    _mount_template_routes(router, svc, read_g, write_g)
    _mount_module_routes(router, svc, read_g, write_g)

    @router.get("/knowledge/search", dependencies=read_g)
    def search_knowledge(
        request: Request, q: str = Query("", max_length=240), spec: str = "",
        low: float | None = Query(None, alias="min", allow_inf_nan=False),
        high: float | None = Query(None, alias="max", allow_inf_nan=False),
        unit: str = "", cardsOnly: bool = False, indexOnly: bool = False, material: str = "", platform: str = "",
        structure: str = "", station: str = "", voltage: str = "",
    ):
        result = search(svc, _owner(request), q, spec, low, high, unit, cardsOnly or indexOnly,
                      material=material, platform=platform, structure=structure, station=station, voltage=voltage)
        if indexOnly:
            return {"count": result["count"], "items": [
                {key: card[key] for key in ("id", "kind", "name", "version", "etag")}
                for card in result["cards"]
            ]}
        return result

    @router.get("/knowledge/source/{kind}/{asset_id}/{version}", dependencies=read_g)
    def knowledge_source(request: Request, kind: str, asset_id: str, version: int, etag: str | None = None):
        return resolve_source(svc, _owner(request), kind, asset_id, version, etag)

    @router.post("/export/pptx", dependencies=read_g)
    def export_pptx(request: Request, body: ExportPptxPayload):
        res = _wrap(lambda: svc.export_pptx(_owner(request), body.document, body.drawingId, body.artboardIds))
        if isinstance(res, JSONResponse):
            return res
        pptx_bytes, filename, meta = res
        return Response(
            content=pptx_bytes,
            media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
            headers={
                "Content-Disposition": f"attachment; filename*=UTF-8''{quote(filename)}",
                "X-Profile-Export-Meta": json.dumps(meta, ensure_ascii=True),
            },
        )

    @router.post("/export/comparison-pptx", dependencies=read_g)
    def export_comparison_pptx(request: Request, body: ExportComparisonPptxPayload):
        _owner(request)
        pptx_bytes, filename, meta = build_comparison_pptx(body.model_dump())
        return Response(
            content=pptx_bytes,
            media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
            headers={
                "Content-Disposition": f"attachment; filename*=UTF-8''{quote(filename)}",
                "X-Profile-Export-Meta": json.dumps(meta, ensure_ascii=True),
            },
        )

    @router.post("/flow-table/parse", dependencies=read_g)
    def parse_flow_table(body: FlowTableParsePayload):
        try:
            raw = base64.b64decode(body.contentBase64, validate=True)
            return parse_flow_table_bytes(raw, body.filename, sheet=body.sheet, column_map=body.columnMap)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    return router
