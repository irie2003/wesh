"""Initialisation de la base au démarrage.

En local/Docker, les migrations sont lancées par la commande de démarrage
(`alembic upgrade head`). Sur Vercel (serverless), il n'existe aucune commande
de démarrage : on applique donc les migrations depuis l'application elle-même,
en sérialisant les démarrages à froid concurrents avec un verrou PostgreSQL.
"""

from __future__ import annotations

import logging
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import text

from app.core.config import settings
from app.core.database import engine

logger = logging.getLogger("tender_ai.bootstrap")

BACKEND_DIR = Path(__file__).resolve().parents[2]
_MIGRATION_LOCK_KEY = 728104  # clé arbitraire du verrou consultatif PostgreSQL


def _alembic_config() -> Config:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    # `alembic/env.py` relit DATABASE_URL depuis les settings de l'application.
    return config


def ensure_database_ready() -> None:
    """Applique `alembic upgrade head` une fois, de façon sûre et idempotente."""
    if not settings.database_url:
        logger.warning("DATABASE_URL absente : migrations ignorées.")
        return

    config = _alembic_config()

    with engine.connect() as connection:
        connection.execute(text("SELECT pg_advisory_lock(:key)"), {"key": _MIGRATION_LOCK_KEY})
        try:
            command.upgrade(config, "head")
            logger.info("Base de données à jour (alembic head).")
        finally:
            connection.execute(
                text("SELECT pg_advisory_unlock(:key)"), {"key": _MIGRATION_LOCK_KEY}
            )
            connection.commit()
