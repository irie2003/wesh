import os

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration centralisée de l'application TENDER AI."""

    app_name: str = "TENDER AI API"
    app_env: str = "development"
    api_v1_prefix: str = "/api/v1"

    database_url: str = "postgresql+psycopg://tender_user:change_me_in_production@localhost:5432/tender_ai"
    # Variables injectées par l'intégration Neon / Vercel Postgres. Elles servent
    # de repli quand DATABASE_URL n'est pas définie (l'intégration Vercel nomme
    # parfois la connexion POSTGRES_URL_NON_POOLING au lieu de DATABASE_URL).
    postgres_url: str = ""
    postgres_url_non_pooling: str = ""
    postgres_url_no_ssl: str = ""
    backend_cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    backend_cors_origin_regex: str = ""

    # --- Moteur LLM (API compatible OpenAI) ---
    llm_api_key: str = ""
    llm_base_url: str = "https://api.featherless.ai/v1"
    llm_model: str = "Qwen/Qwen3-8B"
    llm_timeout_seconds: float = 180.0
    llm_max_tokens: int = 2048
    llm_temperature: float = 0.2
    llm_enable_thinking: bool = False
    llm_send_chat_template_kwargs: bool = True

    upload_dir: str = "./storage/documents"
    tesseract_cmd: str = "tesseract"

    # --- Déploiement (Vercel / Docker) ---
    # Sur Vercel (serverless), l'instance ne vit pas entre deux requêtes :
    # les tâches périodiques internes sont désactivées et remplacées par des crons.
    auto_migrate: bool = False
    enable_inprocess_scheduler: bool = True
    # Secret attendu sur /api/v1/cron/* (Vercel Cron envoie "Authorization: Bearer <secret>").
    cron_secret: str = ""

    # --- Collecte automatisée Playwright / RSS (Phase 4) ---
    collector_enabled: bool = True
    collector_user_agent: str = "TENDER-AI-Collector/1.0 (+https://tender-ai.local)"
    collector_timeout_seconds: float = 45.0
    collector_max_items_per_source: int = 50
    collector_interval_minutes: int = 180
    # Ignore les avis dont la date limite est déjà passée (veille d'opportunités actives).
    collector_skip_expired: bool = True
    # Délai laissé au JavaScript de la page (ex. DataTables) avant l'extraction.
    collector_render_delay_ms: int = 1500

    # --- Notifications d'échéances (Phase 4) ---
    notification_scan_enabled: bool = True
    notification_scan_interval_minutes: int = 360
    notification_deadline_days: int = 7

    model_config = SettingsConfigDict(
        env_file="../.env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @model_validator(mode="before")
    @classmethod
    def resolve_database_url(cls, data):
        """Déduit DATABASE_URL des variables Neon si elle est absente."""
        if isinstance(data, dict) and not str(data.get("database_url") or "").strip():
            for key in ("postgres_url_non_pooling", "postgres_url"):
                value = data.get(key)
                if isinstance(value, str) and value.strip():
                    data["database_url"] = value.strip()
                    break
        return data

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        """Convertit postgres:// ou postgresql:// (Render, Railway, Neon) vers le driver psycopg v3."""
        if isinstance(value, str):
            trimmed = value.strip()
            if trimmed.startswith("postgres://"):
                return "postgresql+psycopg://" + trimmed[len("postgres://") :]
            if trimmed.startswith("postgresql://"):
                return "postgresql+psycopg://" + trimmed[len("postgresql://") :]
        return value

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.backend_cors_origins.split(",") if origin.strip()]

    @property
    def llm_configured(self) -> bool:
        return bool(self.llm_api_key.strip())

    @property
    def is_serverless(self) -> bool:
        """Vrai sur Vercel/AWS Lambda : pas de processus long ni de disque persistant."""
        return bool(os.environ.get("VERCEL") or os.environ.get("AWS_LAMBDA_FUNCTION_NAME"))

    @property
    def scheduler_enabled(self) -> bool:
        """Les boucles asyncio ne survivent pas au serverless : on les coupe."""
        return self.enable_inprocess_scheduler and not self.is_serverless

    @property
    def auto_migrate_enabled(self) -> bool:
        """Applique les migrations Alembic au démarrage (obligatoire sur Vercel)."""
        return self.auto_migrate or self.is_serverless


settings = Settings()
