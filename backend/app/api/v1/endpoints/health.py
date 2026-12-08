import importlib.util
from datetime import datetime, timezone

from fastapi import APIRouter

from app.core.config import settings
from app.core.database import check_database_connection
from app.schemas.common import HealthResponse, ModuleStatus

router = APIRouter(prefix="/health", tags=["Health"])


@router.get("", response_model=HealthResponse)
def get_health() -> HealthResponse:
    db_ok = check_database_connection()
    llm_ok = settings.llm_configured
    playwright_installed = importlib.util.find_spec("playwright") is not None
    http_collector_installed = importlib.util.find_spec("bs4") is not None
    ocr_installed = (
        importlib.util.find_spec("fitz") is not None
        and importlib.util.find_spec("pytesseract") is not None
    )
    collector_ready = (playwright_installed or http_collector_installed) and settings.collector_enabled

    modules = [
        ModuleStatus(
            name="PostgreSQL / SQLAlchemy",
            state="ready" if db_ok else "unconfigured",
            detail="Connexion active" if db_ok else "Base de données non joignable ou non initialisée",
        ),
        ModuleStatus(
            name="CRUD Appels d'offres, Candidatures & Documents",
            state="ready" if db_ok else "unconfigured",
            detail="Endpoints Phase 2 actifs" if db_ok else "En attente de connexion PostgreSQL",
        ),
        ModuleStatus(
            name="PyMuPDF & Tesseract OCR",
            state="ready" if ocr_installed else "unconfigured",
            detail=(
                "Pipeline d'extraction PDF et OCR opérationnel (Phase 3)"
                if ocr_installed
                else "Indisponible dans cet environnement (déploiement Docker requis)"
            ),
        ),
        ModuleStatus(
            name=f"Moteur IA — {settings.llm_model} (Analyse & Assistant)",
            state="ready" if llm_ok else "unconfigured",
            detail=(
                f"Opérationnel avec {settings.llm_model}"
                if llm_ok
                else "Clé LLM_API_KEY manquante"
            ),
        ),
        ModuleStatus(
            name="Collecteur Playwright & sources",
            state="ready" if collector_ready else "unconfigured",
            detail=(
                "Collecte HTML (Playwright ou repli HTTP) et RSS active (Phase 4)"
                if collector_ready
                else "Collecte désactivée ou aucune méthode d'extraction HTML disponible"
            ),
        ),
        ModuleStatus(
            name="Notifications d'échéances",
            state="ready" if db_ok else "unconfigured",
            detail=(
                "Scan périodique et alertes anti-doublon (Phase 4)"
                if db_ok
                else "En attente de connexion PostgreSQL"
            ),
        ),
        ModuleStatus(
            name="Veille périodique & matching profil",
            state="ready" if db_ok and settings.collector_enabled else "unconfigured",
            detail=(
                f"Collecte toutes les {settings.collector_interval_minutes} min + scoring profil (Phase 5)"
                if db_ok and settings.collector_enabled and settings.scheduler_enabled
                else "Déclenchée par les crons /api/v1/cron/* (hébergement serverless)"
                if db_ok and settings.collector_enabled
                else "Collecte désactivée ou base indisponible"
            ),
        ),
    ]

    return HealthResponse(
        status="ok",
        app_name=settings.app_name,
        environment=settings.app_env,
        database_connected=db_ok,
        llm_configured=llm_ok,
        llm_model=settings.llm_model,
        timestamp=datetime.now(timezone.utc),
        modules=modules,
    )
