"""Read-only Studio AI proposal and apply-time authorization."""
import asyncio
import hashlib
from contextlib import suppress

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import Field, ValidationError
from starlette.concurrency import run_in_threadpool

from .. import identity
from .ai_gateway import Contract, propose
from .semantic_cards import resolve_source


class Source(Contract):
    id: str = Field(min_length=1, max_length=160)
    version: int = Field(ge=1)


class ImageBasis(Contract):
    boardId: str = Field(min_length=1, max_length=160)
    sha256: str = Field(pattern="^[0-9a-f]{64}$")


class Draft(Contract):
    requestId: str = Field(min_length=1, max_length=160)
    prompt: str = Field(min_length=1, max_length=2000)
    selectedIds: list[str] = Field(max_length=64)
    boardId: str = Field(min_length=1, max_length=160)
    document: dict
    images: list[ImageBasis] = Field(default_factory=list)
    saved: bool = False
    drawingId: str | None = Field(default=None, min_length=1, max_length=160)
    baseEtag: str | None = Field(default=None, min_length=1, max_length=160)
    source: Source | None = None


async def bounded_payload(request: Request) -> Draft:
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > 8 * 1024 * 1024:
            raise HTTPException(413, "AI 工作副本超過 8 MiB。")
        data.extend(chunk)
    try:
        body = Draft.model_validate_json(data)
    except ValidationError:
        raise HTTPException(422, "請確認 AI 請求欄位與長度。") from None
    # Also reject old clients sending entire SEM documents. Never echo input.
    pending = [body.model_dump()]
    while pending:
        item = pending.pop()
        if isinstance(item, dict):
            if "dataUrl" in item:
                raise HTTPException(422, "文字 AI 請求不可包含影像。")
            pending.extend(item.keys())
            pending.extend(item.values())
        elif isinstance(item, list):
            pending.extend(item)
        elif isinstance(item, str) and "data:image/" in item.lower():
            raise HTTPException(422, "文字 AI 請求不可包含影像。")
    return body


def saved_images(doc: dict) -> list[ImageBasis]:
    images = []
    for board in doc["artboards"]:
        image = board.get("referenceImage")
        if image is None:
            continue
        if not isinstance(image, dict) or not isinstance(image.get("dataUrl"), str):
            raise HTTPException(409, "已存底圖來源無效。")
        digest = hashlib.sha256(image["dataUrl"].encode()).hexdigest()
        images.append(ImageBasis(boardId=board["id"], sha256=digest))
    return images


def context_for(body: Draft, owner: str, service, knowledge) -> dict:
    if bool(body.drawingId) != bool(body.baseEtag):
        raise HTTPException(422, "雲端圖面需同時提供圖面與版本。")
    if body.saved and not body.drawingId:
        raise HTTPException(422, "已儲存圖面需提供版本。")
    if body.drawingId:
        working = service.get_drawing(owner, body.drawingId)
        if working["workingEtag"] != body.baseEtag:
            raise HTTPException(409, "圖面版本已變更，請先核對。")
        if body.saved and saved_images(working["document"]) != body.images:
            raise HTTPException(409, "底圖來源已變更，請重新核對。")
    doc = body.document
    nodes = doc.get("nodes")
    boards = doc.get("artboards")
    if not isinstance(nodes, dict) or not isinstance(boards, list):
        raise HTTPException(422, "工作副本格式錯誤。")
    board_ids = {b.get("id") for b in boards if isinstance(b, dict) and isinstance(b.get("id"), str)}
    image_ids = {image.boardId for image in body.images}
    if not image_ids <= board_ids or len(image_ids) != len(body.images):
        raise HTTPException(409, "底圖與畫板不符。")
    matching = [b for b in boards if isinstance(b, dict) and b.get("id") == body.boardId]
    if len(matching) != 1 or doc.get("activeArtboardId") != body.boardId:
        raise HTTPException(409, "請重新選取目前畫板。")
    if not body.prompt.strip() or len(set(body.selectedIds)) != len(body.selectedIds):
        raise HTTPException(422, "請確認指令與選取範圍。")
    reachable = set()
    pending = [matching[0].get("nodeIds")]
    while pending:
        ids = pending.pop()
        if not isinstance(ids, list):
            raise HTTPException(422, "畫板結構無效。")
        for node_id in ids:
            if not isinstance(node_id, str) or not isinstance(nodes.get(node_id), dict):
                raise HTTPException(422, "物件引用無效。")
            if node_id not in reachable:
                reachable.add(node_id)
                if nodes[node_id].get("type") == "group":
                    pending.append(nodes[node_id].get("childIds"))
    targets = []
    for node_id in body.selectedIds:
        if (node_id not in reachable or nodes[node_id].get("id") != node_id
                or node_id in ("@board", "@new") or len(node_id) > 160):
            raise HTTPException(409, "選取物件已不在畫板上。")
        kind = nodes[node_id].get("type")
        if not isinstance(kind, str) or len(kind) > 50:
            raise HTTPException(422, "物件類型無效。")
        targets.append({"id": node_id, "type": kind})
    context = {"prompt": body.prompt, "targets": targets}
    if body.source:
        source = resolve_source(knowledge, owner, "module", body.source.id, body.source.version)
        context["source"] = body.source.model_dump() | {
            "parameters": [str(p)[:80] for p in source["card"]["parameters"][:64]]
        }
    return context


async def cancellable(request: Request, context: dict):
    task = asyncio.create_task(propose(context, request.state.user["local"]))
    try:
        while not task.done():
            if await request.is_disconnected():
                raise HTTPException(499, "已取消。")
            await asyncio.wait({task}, timeout=0.2)
        return task.result()
    finally:
        if not task.done():
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task


def build_ai_router(service, knowledge):
    router = APIRouter(prefix="/api/profile/ai-draft", dependencies=[Depends(identity.require("profile:write"))])
    slots = asyncio.Semaphore(4)

    @router.post("/check")
    def check(request: Request, body: Draft = Depends(bounded_payload)):
        context_for(body, request.state.user["owner"], service, knowledge)
        return {"requestId": body.requestId, "images": body.images}

    @router.post("")
    async def draft(request: Request, body: Draft = Depends(bounded_payload)):
        if slots.locked():
            raise HTTPException(429, "AI 工作已滿，請稍後再試。")
        async with slots:
            owner = request.state.user["owner"]
            context = await run_in_threadpool(context_for, body, owner, service, knowledge)
            result = await cancellable(request, context)
            if body.drawingId or body.source:
                await run_in_threadpool(context_for, body, owner, service, knowledge)
            return {
                **result, "requestId": body.requestId, "images": body.images,
                "basis": body.model_dump(include={"drawingId", "baseEtag", "boardId", "selectedIds", "source"}),
            }

    return router
