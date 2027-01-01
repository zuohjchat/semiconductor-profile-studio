"""Product entry for Semiconductor Profile Studio."""
import os
from pathlib import Path

from .profile.ai_router import build_ai_router
from .profile.knowledge_service import KnowledgeService
from .profile.router import build_router
from .profile.service import ProfileService
from .profile.wave2_router import build_wave2_router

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
    knowledge = KnowledgeService(db_path, service)
    app.include_router(build_router(service))
    app.include_router(build_ai_router(service, knowledge))
    app.include_router(build_wave2_router(knowledge))
    return service.health_check
