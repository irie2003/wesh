from fastapi import APIRouter

from app.api.v1.endpoints import (
    analysis,
    applications,
    assistant,
    cron,
    dashboard,
    documents,
    health,
    notifications,
    search,
    settings,
    tenders,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(dashboard.router)
api_router.include_router(tenders.router)
api_router.include_router(search.router)
api_router.include_router(analysis.router)
api_router.include_router(applications.router)
api_router.include_router(documents.router)
api_router.include_router(assistant.router)
api_router.include_router(notifications.router)
api_router.include_router(settings.router)
api_router.include_router(cron.router)
