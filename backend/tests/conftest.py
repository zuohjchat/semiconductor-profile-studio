import os
import pytest


@pytest.fixture(autouse=True)
def isolated_identity(monkeypatch):
    for key in list(os.environ):
        if key.startswith("OIDC_"):
            monkeypatch.delenv(key)
        elif key.lower().endswith("_proxy") and os.environ[key].strip().lower().startswith("socks"):
            monkeypatch.delenv(key)
    monkeypatch.setenv("FOUNDRY_AUTH", "local")
    monkeypatch.setenv("FOUNDRY_DEMO", "editor")
