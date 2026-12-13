"""Environment-driven configuration. Every secret comes from the environment, never from code."""
import os
from functools import lru_cache

from pydantic import BaseModel


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default)


class Settings(BaseModel):
    env: str = "development"
    database_url: str = "sqlite:///./deskos.db"
    secret_key: str = "dev-insecure-change-me"
    cors_origins: list[str] = []
    session_days: int = 30
    public_url: str = "http://localhost:8000"
    frontend_dist: str = ""
    # Optional integrations — absent values disable the integration, never fake it.
    google_client_id: str = ""
    google_client_secret: str = ""
    anthropic_api_key: str = ""
    ai_model: str = "claude-opus-5-5"
    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = "mailto:admin@localhost"
    smtp_url: str = ""
    allow_registration: bool = True
    scheduler_enabled: bool = True

    @property
    def is_production(self) -> bool:
        return self.env == "production"


@lru_cache
def get_settings() -> Settings:
    s = Settings(
        env=_env("DESKOS_ENV", "development"),
        database_url=_env("DESKOS_DATABASE_URL", "sqlite:///./deskos.db"),
        secret_key=_env("DESKOS_SECRET_KEY", "dev-insecure-change-me"),
        cors_origins=[o for o in _env("DESKOS_CORS_ORIGINS").split(",") if o],
        session_days=int(_env("DESKOS_SESSION_DAYS", "30")),
        public_url=_env("DESKOS_PUBLIC_URL", "http://localhost:8000").rstrip("/"),
        frontend_dist=_env("DESKOS_FRONTEND_DIST"),
        google_client_id=_env("GOOGLE_CLIENT_ID"),
        google_client_secret=_env("GOOGLE_CLIENT_SECRET"),
        anthropic_api_key=_env("ANTHROPIC_API_KEY"),
        ai_model=_env("DESKOS_AI_MODEL", "claude-opus-5-5"),
        vapid_public_key=_env("VAPID_PUBLIC_KEY"),
        vapid_private_key=_env("VAPID_PRIVATE_KEY"),
        vapid_subject=_env("VAPID_SUBJECT", "mailto:admin@localhost"),
        smtp_url=_env("DESKOS_SMTP_URL"),
        allow_registration=_env("DESKOS_ALLOW_REGISTRATION", "true").lower() == "true",
        scheduler_enabled=_env("DESKOS_SCHEDULER", "true").lower() == "true",
    )
    if s.is_production and s.secret_key == "dev-insecure-change-me":
        raise RuntimeError("DESKOS_SECRET_KEY must be set in production")
    return s
