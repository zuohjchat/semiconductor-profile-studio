"""Single-worker, server-side OIDC sessions. No provider tokens in cookies."""
import hashlib
import json
import os
import time
import secrets
from urllib.parse import urlsplit, urlencode

from authlib.integrations.starlette_client import OAuth
from fastapi import Request, HTTPException
from fastapi.responses import RedirectResponse, PlainTextResponse

COOKIE = "__Host-foundry"


def require(permission):
    def check(request: Request):
        user = request.state.user
        if not user:
            raise HTTPException(401, "請重新登入")
        if request.headers.get("X-Foundry-Context", user["context"]) != user["context"]:
            raise HTTPException(403, "登入狀態已改變")
        if permission not in user["permissions"]:
            raise HTTPException(403, "沒有此操作權限")
    return check


def settings():
    keys = ("ISSUER", "ORIGIN", "CLIENT_ID", "CLIENT_SECRET", "ROLE_PATH")
    issuer, origin, client, secret, roles = values = [
        os.getenv("OIDC_" + key, "").strip() for key in keys]
    if not all(values):
        raise RuntimeError("Incomplete OIDC configuration")
    for url in (issuer, origin):
        parsed = urlsplit(url)
        if (parsed.scheme != "https" or not parsed.hostname or parsed.username
                or parsed.query or parsed.fragment or url.endswith("/")):
            raise RuntimeError("Invalid OIDC URL")
    if urlsplit(origin).path:
        raise RuntimeError("Origin must not contain a path")
    remote = OAuth().register("enterprise", client_id=client, client_secret=secret,
                              server_metadata_url=issuer + "/.well-known/openid-configuration",
                              client_kwargs={"scope": "openid profile", "code_challenge_method": "S256"})
    return remote, issuer, origin, roles, client


def profile(claims, path, grants):
    roles = claims
    for part in path.split("/"):
        roles = roles[part]
    if not isinstance(roles, list) or not all(isinstance(role, str) for role in roles):
        raise ValueError("Invalid roles")
    permissions = sorted({p for role in roles for p in grants.get(role, ())})
    if not isinstance(claims["sub"], str) or not claims["sub"].strip():
        raise ValueError("Invalid subject")
    principal = json.dumps([claims["iss"], claims["sub"]]).encode()
    return dict(owner=hashlib.sha256(principal).hexdigest(), context=secrets.token_hex(16),
                name=claims.get("preferred_username") or claims["sub"],
                permissions=permissions, local=False)


def install(app, grants, examples):
    mode = os.getenv("FOUNDRY_AUTH", "enterprise")
    local = mode == "local"
    if local:
        if any(key.startswith("OIDC_") for key in os.environ):
            raise RuntimeError("Do not mix local and enterprise settings")
        choice = os.getenv("FOUNDRY_DEMO", "editor")
        demo = dict(owner="local:"+choice, context="demo-"+choice, name=choice, permissions=examples[choice], local=True)
    elif mode == "enterprise":
        remote, issuer, origin, roles, client = settings()
    else:
        raise RuntimeError("Unknown authentication mode")
    sessions = {}

    @app.middleware("http")
    async def authenticate(request: Request, call_next):
        if local:
            hosts = {"127.0.0.1", "localhost", "::1"}
            if request.client and request.client.host == "testclient":
                hosts.update({"testclient", "testserver"})
            if not request.client or request.client.host not in hosts or request.url.hostname not in hosts:
                return PlainTextResponse("Local only", 403)
        if request.method not in ("GET", "HEAD", "OPTIONS"):
            source = request.headers.get("origin")
            expected = str(request.base_url).rstrip("/") if local else origin
            if (source and source != expected) or (not local and not source):
                return PlainTextResponse("Invalid origin", 403)
        sid = request.cookies.get(COOKIE)
        request.state.user = demo if local else None
        if not local:
            entry = sessions.get(sid)
            if entry and entry[0] > time.time():
                request.state.user = entry[1]
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Frame-Options"] = "DENY"
        return response

    @app.get("/api/session")
    def session(request: Request):
        if not request.state.user:
            raise HTTPException(401, "請登入或重新登入")
        return request.state.user

    if not local:
        enterprise_routes(app, sessions, remote, issuer, origin, roles, client, grants)


def enterprise_routes(app, sessions, remote, issuer, origin, roles, client, grants):
    def save(response, user, state, expires):
        now = time.time()
        for key, entry in list(sessions.items()):
            if entry[0] <= now:
                del sessions[key]
        if len(sessions) >= 4096 or expires <= now:
            return PlainTextResponse("工作階段無法建立，請稍後重試", 503)
        sid = secrets.token_urlsafe(32)
        sessions[sid] = (expires, user, state)
        response.set_cookie(COOKIE, sid, secure=True, httponly=True, samesite="lax",
                            max_age=int(expires-now))
        return response

    @app.get("/api/login")
    async def login(request: Request):
        try:
            metadata = await remote.load_server_metadata()
            if metadata["issuer"] != issuer or not all(metadata[key].startswith("https://") for key in
                    ("authorization_endpoint", "token_endpoint", "jwks_uri", "end_session_endpoint")):
                raise ValueError()
            request.scope["session"] = {}
            response = await remote.authorize_redirect(request, origin + "/api/callback")
            sessions.pop(request.cookies.get(COOKIE), None)
            return save(response, None, request.session, time.time()+300)
        except Exception:
            return PlainTextResponse("登入服務無法使用，請返回重試", 503)

    @app.get("/api/callback")
    async def callback(request: Request):
        try:
            expires, user, state = sessions.pop(request.cookies.get(COOKIE))
            if user or expires <= time.time():
                raise ValueError()
            request.scope["session"] = state
            token = await remote.authorize_access_token(request, leeway=0)
            if not token.get("id_token"):
                raise ValueError()
            claims = token["userinfo"]
            if claims["iss"] != issuer or not claims["sub"]:
                raise ValueError()
            return save(RedirectResponse("/", 303), profile(claims, roles, grants), {},
                        min(time.time()+1800, claims["exp"]))
        except Exception:
            return PlainTextResponse("登入失敗，請返回重新登入", 401)

    @app.post("/api/logout")
    async def logout(request: Request):
        sessions.pop(request.cookies.get(COOKIE), None)
        endpoint = remote.server_metadata.get("end_session_endpoint")
        target = endpoint + "?" + urlencode(dict(client_id=client, post_logout_redirect_uri=origin+"/")) if endpoint else "/"
        response = RedirectResponse(target, 303)
        response.delete_cookie(COOKIE, secure=True)
        return response
