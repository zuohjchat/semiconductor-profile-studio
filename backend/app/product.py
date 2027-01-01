"""Product entry for Semiconductor Profile Studio."""
import os
from pathlib import Path

from .profile.router import build_router
from .profile.service import ProfileService

GRANTS = {
    "reader": ("profile:read",),
    "editor": ("profile:read", "profile:write"),
    "admin": ("profile:read", "profile:write"),
}
EXAMPLES = {
    "reader": ["profile:read"],
    "editor": ["profile:read", "profile:write"],
}


def mount(app, path):
    default_db = Path(__file__).resolve().parents[1] / "data" / "profile_studio.db"
    db_path = Path(path) if path else Path(os.getenv("PROFILE_DB_PATH", str(default_db)))
    service = ProfileService(db_path)
    app.include_router(build_router(service))
    return service.health_check
