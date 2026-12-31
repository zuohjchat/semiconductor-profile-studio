import logging
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from . import identity, product

log = logging.getLogger("uvicorn.error")


def create_app(path=None):
    app = FastAPI()
    identity.install(app, product.GRANTS, product.EXAMPLES)
    probe = product.mount(app, path)

    @app.get("/api/health")
    def health():
        probe()
        return {"status": "ok"}

    @app.middleware("http")
    async def record(request: Request, call_next):
        response = await call_next(request)
        route = request.scope.get("route")
        if route:
            log.info("%s %s status=%d", request.method, route.path, response.status_code)
        return response

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request, error):
        return JSONResponse({"detail": "請確認欄位格式及長度"}, status_code=422)

    @app.exception_handler(LookupError)
    async def missing(request, error):
        return JSONResponse({"detail": "找不到這筆資料"}, status_code=404)

    dist = Path(__file__).resolve().parents[2] / "frontend/dist"
    if dist.is_dir():
        app.mount("/", StaticFiles(directory=dist, html=True))
    return app
