import time
from urllib.parse import parse_qs, urlsplit

import pytest
import httpx
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from joserfc import jwt
from joserfc.jwk import RSAKey
from app import identity, product
from app.main import create_app


def test_configuration(tmp_path, monkeypatch):
    monkeypatch.delenv("FOUNDRY_AUTH")
    with pytest.raises(RuntimeError, match="Incomplete"):
        create_app(tmp_path/"test.db")
    monkeypatch.setenv("FOUNDRY_AUTH", "local")
    monkeypatch.setenv("OIDC_CLIENT_ID", "mixed")
    with pytest.raises(RuntimeError, match="mix"):
        create_app(tmp_path/"test.db")


def test_local_boundary(tmp_path):
    api = TestClient(create_app(tmp_path/"test.db"))
    assert api.get("/api/session").json()["local"]
    assert api.get("/api/session", headers={"Host":"remote.invalid"}).status_code == 403
    assert api.post("/api/logout", headers={"Origin":"https://other.invalid"}).status_code == 403


ISSUER = "https://id.invalid/realm"
ORIGIN = "https://app.invalid"


@pytest.fixture
def enterprise(monkeypatch, tmp_path):
    monkeypatch.setenv("FOUNDRY_AUTH", "enterprise")
    for key, value in dict(ISSUER=ISSUER, ORIGIN=ORIGIN, CLIENT_ID="test", CLIENT_SECRET="fixture",
                           ROLE_PATH="team/roles").items():
        monkeypatch.setenv("OIDC_"+key, value)
    monkeypatch.setattr(product, "GRANTS", {"observer":["read"]})
    key = RSAKey.generate_key(parameters={"kid":"fixture"})
    claims = dict(iss=ISSUER, sub="synthetic", aud="test", iat=int(time.time()),
                  exp=int(time.time())+600, team={"roles":["observer"]})

    async def respond(self, request, **kwargs):
        path = request.url.path
        if path.endswith("/openid-configuration"):
            data = dict(issuer=ISSUER, authorization_endpoint=ISSUER+"/authorize",
                        token_endpoint=ISSUER+"/token", jwks_uri=ISSUER+"/keys",
                        end_session_endpoint=ISSUER+"/logout")
        elif path.endswith("/keys"):
            data = {"keys":[key.as_dict(private=False)]}
        elif path.endswith("/token"):
            assert b"code_verifier=" in request.content
            if claims.pop("bad_signature", False):
                signer = RSAKey.generate_key(parameters={"kid":"fixture"})
            else:
                signer = key
            data = dict(access_token="fixture", token_type="Bearer",
                        id_token=jwt.encode({"alg":"RS256", "kid":"fixture"}, claims, signer))
        else:
            raise AssertionError(path)
        return httpx.Response(200, request=request, json=data)

    monkeypatch.setattr(httpx.AsyncClient, "send", respond)
    app = FastAPI()
    identity.install(app, product.GRANTS, {})
    for permission in ("read", "write"):
        app.get("/"+permission, dependencies=[Depends(identity.require(permission))])(lambda: True)
    return TestClient(app, base_url=ORIGIN, follow_redirects=False), claims


def begin(api, claims):
    redirect = api.get("/api/login")
    assert redirect.status_code == 302
    query = parse_qs(urlsplit(redirect.headers["location"]).query)
    assert query["redirect_uri"] == [ORIGIN+"/api/callback"]
    assert query["code_challenge_method"] == ["S256"]
    claims["nonce"] = query["nonce"][0]
    return "/api/callback?code=fixture&state="+query["state"][0]


def test_account_and_login_boundary(enterprise):
    api, claims = enterprise

    def login():
        assert api.get(begin(api, claims)).status_code == 303
        return api.get("/api/session").json()

    first = login()
    claims["preferred_username"] = "renamed"
    second = login()
    assert first["owner"] == second["owner"]
    assert first["context"] != second["context"]
    assert api.get("/read", headers={"X-Foundry-Context": first["context"]}).status_code == 403
    assert api.get("/read", headers={"X-Foundry-Context": second["context"]}).status_code == 200
    claims["sub"] = "another"
    assert login()["owner"] != second["owner"]


def test_login_logout(enterprise):
    api, claims = enterprise
    assert api.get("/read").status_code == 401
    assert api.get(begin(api, claims)).status_code == 303
    user = api.get("/api/session").json()
    assert user.pop("owner") and user.pop("context")
    assert user == dict(name="synthetic", local=False, permissions=["read"])
    assert api.get("/read").status_code == 200
    assert api.get("/write").status_code == 403
    assert api.post("/api/logout").status_code == 403
    result = api.post("/api/logout", headers={"Origin":ORIGIN})
    assert result.headers["location"].startswith(ISSUER+"/logout?")
    assert api.get("/read").status_code == 401


@pytest.mark.parametrize("field", ["state", "nonce", "iss", "aud", "exp", "team", "bad_signature"])
def test_invalid_callback(enterprise, field):
    api, claims = enterprise
    url = begin(api, claims)
    if field == "state":
        url += "invalid"
    else:
        claims[field] = 1 if field == "exp" else "invalid"
    assert api.get(url).status_code == 401
    assert api.get("/api/session").status_code == 401


def test_expiry(enterprise, monkeypatch):
    api, claims = enterprise
    assert api.get(begin(api, claims)).status_code == 303
    monkeypatch.setattr(time, "time", lambda: claims["exp"]+1)
    assert api.get("/read").status_code == 401
