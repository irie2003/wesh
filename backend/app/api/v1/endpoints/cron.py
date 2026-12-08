"""Points d'entrée pour les tâches planifiées externes (Vercel Cron).

Sur un hébergeur serverless, aucune boucle `asyncio` ne survit entre deux
requêtes : la collecte et le scan d'échéances sont donc déclenchés par des
crons HTTP. Si `CRON_SECRET` est défini, Vercel envoie automatiquement
`Authorization: Bearer <secret>` et toute requête sans ce jeton est refusée.
"""

from __future__ import annotations

import hmac

from fastapi import APIRouter, HTTPException, Query, Request
from app.core.config import settings
from app.services.notifications import run_deadline_scan_once
from app.services.scraper import run_collector_once

router = APIRouter(prefix="/cron", tags=["Cron"])


def _authorize(request: Request) -> None:
    expected = settings.cron_secret.strip()
    if not expected:
        # Pas de secret configuré (développement) : accès libre.
        return

    header = request.headers.get("authorization", "")
    token = header[7:] if header.lower().startswith("bearer ") else ""
    if not token:
        token = request.query_params.get("token", "")

    if not hmac.compare_digest(token, expected):
        raise HTTPException(status_code=401, detail="Jeton de cron invalide.")


# Vercel Cron n'envoie que des requêtes GET : on accepte GET (documenté) et POST
# (tests manuels), sans dupliquer l'opération dans OpenAPI.
@router.post("/collect")
@router.get("/collect", include_in_schema=False)
def cron_collect(request: Request) -> dict:
    """Collecte les appels d'offres de toutes les sources actives."""
    _authorize(request)
    return run_collector_once()


@router.post("/deadlines")
@router.get("/deadlines", include_in_schema=False)
def cron_deadlines(
    request: Request,
    horizon_days: int | None = Query(default=None, ge=1, le=90),
) -> dict:
    """Scanne les échéances proches et crée les notifications associées."""
    _authorize(request)
    return run_deadline_scan_once(horizon_days)
