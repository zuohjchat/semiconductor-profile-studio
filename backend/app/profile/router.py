"""FastAPI router for Semiconductor Profile Studio V1.1 Wave 1."""
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .. import identity
from .flow import Flow
from .rule import ConflictError, CoreExecutionError
from .service import ProfileService


class ProjectPayload(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=400)
    techTag: str = Field(default="", max_length=60)


class CreateDrawingPayload(BaseModel):
    projectId: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=120)
    document: dict
    thumbnailSvg: str = ""
    note: str = Field(default="", max_length=240)


class SaveWorkingPayload(BaseModel):
    expectedEtag: str = Field(min_length=1, max_length=64)
    name: str | None = Field(default=None, max_length=120)
    document: dict
    thumbnailSvg: str = ""


class CreateRevisionPayload(BaseModel):
    expectedEtag: str = Field(min_length=1, max_length=64)
    document: dict | None = None
    note: str = Field(default="", max_length=240)
    thumbnailSvg: str = ""
    requestId: str | None = Field(default=None, max_length=80)


class RestoreRevisionPayload(BaseModel):
    expectedEtag: str = Field(min_length=1, max_length=64)
    note: str = Field(default="", max_length=240)
    requestId: str | None = Field(default=None, max_length=80)


class SubmitCommandsPayload(BaseModel):
    baseEtag: str = Field(min_length=1, max_length=64)
    commands: list[dict] = Field(min_length=1, max_length=200)
    requestId: str | None = Field(default=None, max_length=80)


class SubmitFlowPayload(BaseModel):
    baseEtag: str = Field(min_length=1, max_length=64)
    flow: Flow
    requestId: str | None = Field(default=None, max_length=80)


class ApplyCandidatePayload(BaseModel):
    expectedEtag: str = Field(min_length=1, max_length=64)


def _owner(request: Request) -> str:
    user = getattr(request.state, "user", None)
    if not user or not user.get("owner"):
        raise HTTPException(401, "請重新登入")
    return user["owner"]


def _wrap_errors(fn):
    try:
        return fn()
    except ConflictError as exc:
        return JSONResponse({"detail": exc.detail, "code": "VERSION_CONFLICT", "current": exc.current}, status_code=409)
    except CoreExecutionError as exc:
        return JSONResponse({"detail": exc.detail, "code": exc.code, "error": exc.payload}, status_code=exc.status_code)


def _register_project_routes(router: APIRouter, service: ProfileService, read_guard: list, write_guard: list) -> None:
    @router.get("/schema/commands", dependencies=read_guard)
    def get_schema():
        return _wrap_errors(service.get_command_schema)

    @router.get("/projects", dependencies=read_guard)
    def list_projects(request: Request):
        return {"items": service.list_projects(_owner(request))}

    @router.post("/projects", dependencies=write_guard, status_code=201)
    def create_project(request: Request, body: ProjectPayload):
        return service.create_project(_owner(request), body.name, body.description, body.techTag)

    @router.patch("/projects/{project_id}", dependencies=write_guard)
    def update_project(request: Request, project_id: str, body: ProjectPayload):
        return service.update_project(_owner(request), project_id, body.name, body.description, body.techTag)

    @router.delete("/projects/{project_id}", dependencies=write_guard)
    def delete_project(request: Request, project_id: str):
        service.delete_project(_owner(request), project_id)
        return {"ok": True}


def _register_candidate_routes(router: APIRouter, service: ProfileService, read_guard: list, write_guard: list) -> None:
    @router.post("/drawings/{drawing_id}/commands", dependencies=write_guard, status_code=201)
    def submit_commands(request: Request, drawing_id: str, body: SubmitCommandsPayload):
        return _wrap_errors(lambda: service.submit_commands(
            _owner(request), drawing_id, body.baseEtag, body.commands, body.requestId,
        ))

    @router.post("/drawings/{drawing_id}/flow", dependencies=read_guard + write_guard, status_code=201)
    def submit_flow(request: Request, drawing_id: str, body: SubmitFlowPayload):
        return _wrap_errors(lambda: service.submit_flow(
            _owner(request), drawing_id, body.baseEtag, body.flow, body.requestId,
        ))

    @router.get("/drawings/{drawing_id}/candidates", dependencies=read_guard)
    def list_candidates(request: Request, drawing_id: str):
        return {"items": service.list_candidates(_owner(request), drawing_id)}

    @router.get("/drawings/{drawing_id}/candidates/{candidate_id}", dependencies=read_guard)
    def get_candidate(request: Request, drawing_id: str, candidate_id: str):
        return service.get_candidate(_owner(request), drawing_id, candidate_id)

    @router.post("/drawings/{drawing_id}/candidates/{candidate_id}/apply", dependencies=write_guard)
    def apply_candidate(request: Request, drawing_id: str, candidate_id: str, body: ApplyCandidatePayload):
        return _wrap_errors(lambda: service.apply_candidate(
            _owner(request), drawing_id, candidate_id, body.expectedEtag,
        ))

    @router.delete("/drawings/{drawing_id}/candidates/{candidate_id}", dependencies=write_guard)
    def discard_candidate(request: Request, drawing_id: str, candidate_id: str):
        def discard():
            service.discard_candidate(_owner(request), drawing_id, candidate_id)
            return {"ok": True}

        return _wrap_errors(discard)


def build_router(service: ProfileService) -> APIRouter:
    router = APIRouter(prefix="/api/profile", tags=["profile"])
    read_guard = [Depends(identity.require("profile:read"))]
    write_guard = [Depends(identity.require("profile:write"))]
    _register_project_routes(router, service, read_guard, write_guard)

    @router.get("/drawings", dependencies=read_guard)
    def list_drawings(request: Request, project_id: str | None = Query(default=None), q: str = Query(default="")):
        return {"items": service.list_drawings(_owner(request), project_id=project_id, query=q)}

    @router.post("/drawings", dependencies=write_guard, status_code=201)
    def create_drawing(request: Request, body: CreateDrawingPayload):
        return _wrap_errors(lambda: service.create_drawing(
            _owner(request), body.projectId, body.name, body.document, body.thumbnailSvg, body.note,
        ))

    @router.get("/drawings/{drawing_id}", dependencies=read_guard)
    def get_drawing(request: Request, drawing_id: str):
        return service.get_drawing(_owner(request), drawing_id)

    @router.put("/drawings/{drawing_id}", dependencies=write_guard)
    def save_working(request: Request, drawing_id: str, body: SaveWorkingPayload):
        return _wrap_errors(lambda: service.save_working(
            _owner(request), drawing_id, body.expectedEtag, body.document, body.name, body.thumbnailSvg,
        ))

    @router.delete("/drawings/{drawing_id}", dependencies=write_guard)
    def delete_drawing(request: Request, drawing_id: str):
        service.delete_drawing(_owner(request), drawing_id)
        return {"ok": True}

    @router.get("/drawings/{drawing_id}/revisions", dependencies=read_guard)
    def list_revisions(request: Request, drawing_id: str):
        return {"items": service.list_revisions(_owner(request), drawing_id)}

    @router.get("/drawings/{drawing_id}/revisions/{rev_num}", dependencies=read_guard)
    def get_revision(request: Request, drawing_id: str, rev_num: int):
        return service.get_revision(_owner(request), drawing_id, rev_num)

    @router.post("/drawings/{drawing_id}/revisions", dependencies=write_guard, status_code=201)
    def create_revision(request: Request, drawing_id: str, body: CreateRevisionPayload):
        return _wrap_errors(lambda: service.create_revision(
            _owner(request), drawing_id, body.expectedEtag, body.document, body.note, body.thumbnailSvg, body.requestId,
        ))

    @router.post("/drawings/{drawing_id}/revisions/{rev_num}/restore", dependencies=write_guard, status_code=201)
    def restore_revision(request: Request, drawing_id: str, rev_num: int, body: RestoreRevisionPayload):
        return _wrap_errors(lambda: service.restore_revision(
            _owner(request), drawing_id, rev_num, body.expectedEtag, body.note, body.requestId,
        ))

    _register_candidate_routes(router, service, read_guard, write_guard)
    return router
