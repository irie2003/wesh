import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.bootstrap import ensure_database_ready
from app.core.config import settings
from app.services.notifications import run_deadline_scan_once
from app.services.scraper import run_collector_once

logger = logging.getLogger("tender_ai.scheduler")


async def _periodic(name: str, interval_minutes: int, fn, initial_delay: int = 12) -> None:
    interval_seconds = max(5, interval_minutes) * 60
    await asyncio.sleep(initial_delay)

    while True:
        try:
            result = await asyncio.to_thread(fn)
            logger.info("%s terminé : %s", name, result)
        except asyncio.CancelledError:
            raise
        except Exception:  # pragma: no cover - dépend de l'environnement
            logger.exception("Échec de la tâche périodique %s", name)
        await asyncio.sleep(interval_seconds)


@asynccontextmanager
async def lifespan(_: FastAPI):
    tasks: list[asyncio.Task] = []

    if settings.auto_migrate_enabled:
        try:
            await asyncio.to_thread(ensure_database_ready)
        except Exception:  # pragma: no cover - dépend de l'hébergeur
            logger.exception("Migrations automatiques impossibles au démarrage")

    if not settings.scheduler_enabled:
        logger.info(
            "Tâches périodiques internes désactivées (serverless) : "
            "elles sont déclenchées par les crons /api/v1/cron/*."
        )
        yield
        return

    if settings.notification_scan_enabled:
        tasks.append(
            asyncio.create_task(
                _periodic(
                    "scan des échéances",
                    settings.notification_scan_interval_minutes,
                    run_deadline_scan_once,
                    initial_delay=12,
                )
            )
        )
    if settings.collector_enabled:
        tasks.append(
            asyncio.create_task(
                _periodic(
                    "collecte automatisée",
                    settings.collector_interval_minutes,
                    run_collector_once,
                    initial_delay=25,
                )
            )
        )

    try:
        yield
    finally:
        for task in tasks:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task


def create_application() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version="0.3.0",
        description="API modulaire TENDER AI — Veille, analyse IA (Qwen/Qwen3-8B) et gestion des appels d'offres IT en Côte d'Ivoire.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_origin_regex=settings.backend_cors_origin_regex.strip() or None,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(api_router, prefix=settings.api_v1_prefix)

    @app.get("/", tags=["Root"])
    def root() -> dict[str, str]:
        return {
            "service": settings.app_name,
            "docs": "/docs",
            "health": f"{settings.api_v1_prefix}/health",
        }

    return app


app = create_application()
