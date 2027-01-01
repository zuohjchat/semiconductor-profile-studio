"""One approved image and its committed source-pixel measurements. No persistence."""
from __future__ import annotations

import base64
import hashlib
import io
import json
import math
import os
from typing import Literal

from fastapi import HTTPException, Request
from fastapi.responses import Response
from PIL import Image, ImageDraw, ImageFont, ImageOps
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Inches
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from .pptx_drawingml import _add_connector, _add_textbox


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Point(Contract):
    x: float = Field(ge=0)
    y: float = Field(ge=0)


class Line(Contract):
    a: Point
    b: Point
    label: str = Field(pattern=r"^[A-Za-z0-9_. -]{1,20}$")
    nm: float | None = Field(default=None, gt=0)


class Sheet(Contract):
    format: Literal["png", "pptx"]
    dataUrl: str
    width: int
    height: int
    sourcePxPerUm: float | None = Field(default=None, gt=0)
    lines: list[Line] = Field(min_length=1, max_length=200)


def grants(owner: str) -> list[str]:
    try:
        policy = json.loads(os.getenv("PROFILE_SEM_EXPORT_GRANTS", "{}"))
    except (ValueError, RecursionError):
        return []
    selected = policy.get(owner) if isinstance(policy, dict) else None
    return selected if isinstance(selected, list) else []


async def read_sheet(request: Request, owner: str) -> Sheet:
    if not grants(owner):
        raise HTTPException(403, "未授權匯出 SEM 成果")
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > 24 * 1024 * 1024:
            raise HTTPException(413, "SEM 成果請求上限為 24 MiB")
        data.extend(chunk)
    try:
        return Sheet.model_validate_json(data)
    except ValidationError:
        raise HTTPException(422, "請確認正式量測線及標籤（限英數、空格、點、底線、減號，共 1–20 字）") from None


def _pixels(sheet: Sheet, owner: str) -> Image.Image:
    prefix, _, payload = sheet.dataUrl.partition(",")
    if prefix not in ("data:image/png;base64", "data:image/jpeg;base64", "data:image/webp;base64"):
        raise HTTPException(422, "僅接受 PNG、JPEG 或 WebP")
    try:
        raw = base64.b64decode(payload, validate=True)
        if hashlib.sha256(raw).hexdigest() not in grants(owner):
            raise HTTPException(403, "此 SEM 原圖未獲授權")
        with Image.open(io.BytesIO(raw), formats=("PNG", "JPEG", "WEBP")) as src:
            if (src.width * src.height > 16_000_000 or src.is_animated
                    or not 0.25 <= src.width / src.height <= 4):
                raise HTTPException(422, "限單幀、1600 萬像素以內、長短邊比不超過 4 的切片")
            oriented = ImageOps.exif_transpose(src)
            if oriented.size != (sheet.width, sheet.height):
                raise HTTPException(409, "原圖尺寸不符，請核對量測來源")
            # A fresh RGB buffer drops EXIF, text chunks, profiles and hidden alpha data.
            clean = Image.new("RGB", oriented.size, "white")
            rgba = oriented.convert("RGBA")
            clean.paste(rgba, mask=rgba.getchannel("A"))
            return clean
    except (OSError, ValueError, Image.DecompressionBombError):
        raise HTTPException(422, "無法讀取 SEM 影像") from None


def _annotations(sheet: Sheet):
    for line in sheet.lines:
        a, b = line.a, line.b
        distance = math.hypot(b.x - a.x, b.y - a.y)
        if not distance or max(a.x, b.x) > sheet.width or max(a.y, b.y) > sheet.height:
            raise HTTPException(422, "量測端點重合或超出原圖")
        text = f"{line.label} {distance:.2f} px"
        if line.nm is not None:
            scale = sheet.sourcePxPerUm
            if not scale or not math.isclose(line.nm, distance * 1000 / scale, rel_tol=1e-6):
                raise HTTPException(409, "量測與校正不符，請重新確認")
            text = f"{line.label} {line.nm:.6g} nm"
        yield a, b, text


def _png(image, lines):
    draw = ImageDraw.Draw(image)
    size = max(10, image.width // 55)
    font = ImageFont.load_default(size=size)
    color = "#ffdf35"
    for a, b, text in lines:
        draw.line((a.x, a.y, b.x, b.y), fill=color, width=max(1, size // 8))
        for p, q in [(a, b), (b, a)]:
            theta = math.atan2(q.y - p.y, q.x - p.x)
            length = min(size * 0.65, math.hypot(q.y - p.y, q.x - p.x) / 3)
            draw.polygon([(p.x, p.y)] + [
                (p.x + length * math.cos(t), p.y + length * math.sin(t))
                for t in (theta - 0.36, theta + 0.36)
            ], fill=color)
        w = draw.textlength(text, font=font)
        x = max(2, min((a.x + b.x - w) / 2, image.width - w - 2))
        y = max(2, min((a.y + b.y) / 2 + 4, image.height - size * 1.4))
        draw.text((x, y), text, font=font, fill=color, stroke_width=1, stroke_fill="black")
    output = io.BytesIO()
    image.save(output, format="PNG")
    return output.getvalue()


def _pptx(image, lines):
    prs = Presentation()
    scale = 12 / image.width
    height = image.height * scale
    prs.slide_width, prs.slide_height = Inches(12), Inches(height)
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    background = io.BytesIO()
    image.save(background, format="PNG")
    slide.shapes.add_picture(background, 0, 0, prs.slide_width, prs.slide_height)
    for a, b, text in lines:
        _add_connector(slide, a.x * scale, a.y * scale, b.x * scale, b.y * scale,
                       color_hex="#FFDF35", width_pt=1.5, head_arrow=True, tail_arrow=True)
        width = min(11, 0.18 * len(text) + 0.2)
        x = max(0, min((a.x + b.x) * scale / 2 - width / 2, 12 - width))
        y = min(height - 0.32, (a.y + b.y) * scale / 2 + 0.05)
        box = _add_textbox(slide, x, y, width, 0.32, text, color="#FFDF35", font_pt=13, bold=True)
        box.fill.solid()
        box.fill.fore_color.rgb = RGBColor(22, 26, 35)
    output = io.BytesIO()
    prs.save(output)
    return output.getvalue()


def render(sheet: Sheet, owner: str):
    image = _pixels(sheet, owner)
    lines = list(_annotations(sheet))
    if sheet.format == "png":
        body = _png(image, lines)
        mime = "image/png"
    else:
        body = _pptx(image, lines)
        mime = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    return Response(body, media_type=mime, headers={
        "Cache-Control": "no-store",
        "Content-Disposition": f"attachment; filename=sem.{sheet.format}",
    })
