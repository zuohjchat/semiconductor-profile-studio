"""Isolated synthetic SEM publication and public derivative checks."""
import base64
import hashlib
import io
import json
import zipfile

from fastapi.testclient import TestClient
from PIL import Image, PngImagePlugin
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE

from app.main import create_app
from test_wave2_features import _rich_doc

URL = "/api/profile/export/sem"
GRANT = "PROFILE_SEM_EXPORT_GRANTS"


def _fixture():
    image = Image.new("RGB", (480, 240), "#555555")
    meta = PngImagePlugin.PngInfo()
    meta.add_text("Comment", "PRIVATE-SEM")
    output = io.BytesIO()
    image.save(output, "PNG", pnginfo=meta)
    raw = output.getvalue()
    body = {
        "format": "png",
        "dataUrl": "data:image/png;base64," + base64.b64encode(raw).decode(),
        "width": 480, "height": 240, "sourcePxPerUm": 1000,
        "lines": [{"a": {"x": 120, "y": 20}, "b": {"x": 120, "y": 70}, "label": "T1", "nm": 50}],
    }
    return body, hashlib.sha256(raw).hexdigest()


def test_access_requires_owner_exact_image_and_role(tmp_path, monkeypatch):
    body, digest = _fixture()
    api = TestClient(create_app(tmp_path / "access.db"))
    headers = {"X-SEM-Digest": digest}
    for policy in ("", "{}", "invalid", json.dumps({"local:other": [digest]}),
                   json.dumps({"local:editor": ["*"]})):
        monkeypatch.setenv(GRANT, policy)
        assert api.post(URL + "/access", headers=headers).json() == {"allowed": False}
        assert api.post(URL, json=body).status_code == 403
    monkeypatch.setenv(GRANT, json.dumps({"local:editor": [digest]}))
    assert api.post(URL + "/access", headers=headers).json() == {"allowed": True}
    assert api.post(URL, json=dict(body, dataUrl="data:image/png;base64,AA==")).status_code == 403
    assert api.post(URL, json=dict(body, candidate=True)).status_code == 422
    assert api.post(URL, json=dict(body, width=200)).status_code == 409
    assert api.post(URL, json=dict(body, sourcePxPerUm=50)).status_code == 409
    monkeypatch.delenv(GRANT)
    assert api.post(URL, json=body).status_code == 403
    monkeypatch.setenv("FOUNDRY_DEMO", "reader")
    monkeypatch.setenv(GRANT, json.dumps({"local:reader": [digest]}))
    assert TestClient(create_app(tmp_path / "reader.db")).post(URL, json=body).status_code == 403


def test_png_pptx_layers_and_redaction(tmp_path, monkeypatch):
    body, digest = _fixture()
    monkeypatch.setenv(GRANT, json.dumps({"local:editor": [digest]}))
    api = TestClient(create_app(tmp_path / "export.db"))
    png = api.post(URL, json=body)
    assert png.status_code == 200
    assert png.headers["cache-control"] == "no-store"
    im = Image.open(io.BytesIO(png.content))
    assert im.size == (480, 240) and im.getpixel((120, 30)) == (255, 223, 53)
    assert "Comment" not in im.info
    pptx = api.post(URL, json=dict(body, format="pptx"))
    assert pptx.status_code == 200
    shapes = Presentation(io.BytesIO(pptx.content)).slides[0].shapes
    assert [s.shape_type for s in shapes] == [
        MSO_SHAPE_TYPE.PICTURE, MSO_SHAPE_TYPE.LINE, MSO_SHAPE_TYPE.TEXT_BOX,
    ]
    assert shapes[2].text == "T1 50 nm"
    with zipfile.ZipFile(io.BytesIO(pptx.content)) as z:
        xml = z.read("ppt/slides/slide1.xml")
        assert b"a:headEnd" in xml and b"a:tailEnd" in xml
        assert all(b"PRIVATE-SEM" not in z.read(k) for k in z.namelist())
    del body["lines"][0]["nm"]
    body.pop("sourcePxPerUm")
    result = api.post(URL, json=dict(body, format="pptx"))
    assert Presentation(io.BytesIO(result.content)).slides[0].shapes[2].text == "T1 50.00 px"


def test_public_derivatives_do_not_accept_private_fields(tmp_path):
    api = TestClient(create_app(tmp_path / "public.db"))
    doc = _rich_doc()
    secret = "PRIVATE-SEM"
    board = doc["artboards"][0]
    board.update(calibration={"pxPerUm": 123, "unit": "nm", "imageId": secret},
                 semLines=[{"label": secret}], benchmark={"name": secret},
                 styleOverrides={"fontSize": 14, "note": secret})
    doc["sharedSpecs"] = {"t": {"id": "t", "unit": "nm", "name": "GOX", "note": secret}}
    node = doc["nodes"]["gate_tr"]
    node["specs"]["oxideThick"]["measurement"] = {"source": secret, "value": 48, "unit": "nm"}
    thumb = f'<svg><image href="data:image/png;base64,{secret}"/></svg>'
    tpl = api.post("/api/profile/templates", json={
        "scope": "site", "name": "Public", "document": doc, "thumbnailSvg": thumb,
    })
    assert tpl.status_code == 201 and secret not in tpl.text and not tpl.json()["thumbnailSvg"]
    assert "calibration" not in tpl.json()["document"]["artboards"][0]
    mod = api.post("/api/profile/modules", json={
        "scope": "site", "name": "Public", "nodes": [node], "thumbnailSvg": thumb,
    })
    assert mod.status_code == 201 and secret not in mod.text
    for url in ["/api/profile/knowledge/search", "/api/profile/templates",
                f"/api/profile/knowledge/source/template/{tpl.json()['id']}/1",
                f"/api/profile/knowledge/source/module/{mod.json()['id']}/1"]:
        response = api.get(url)
        assert response.status_code == 200 and secret not in response.text and "data:image" not in response.text
