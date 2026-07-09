from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # ローカル Supabase (supabase start) の既定値
    database_url: str = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
    supabase_jwt_secret: str = "super-secret-jwt-token-with-at-least-32-characters-long"
    supabase_service_role_key: str = ""

    allowed_origins: list[str] = ["http://localhost:5173"]
    rate_limit_per_minute: int = 60
    max_request_body_bytes: int = 1 * 1024 * 1024  # 1MB

    slack_webhook_url: str | None = None

    environment: str = "local"


@lru_cache
def get_settings() -> Settings:
    return Settings()
