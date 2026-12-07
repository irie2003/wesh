from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import check_database_connection, get_db
from app.schemas.company_profile import CompanyProfileOut, CompanyProfileUpdate, MatchRunResponse
from app.services.matching import CompanyMatchingService, get_or_create_profile

router = APIRouter(prefix="/settings", tags=["Paramètres"])


def _require_database() -> None:
    if not check_database_connection():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Base de données PostgreSQL indisponible.",
        )


@router.get("")
def get_public_settings() -> dict:
    return {
        "app_name": settings.app_name,
        "environment": settings.app_env,
        "llm_model": settings.llm_model,
        "llm_configured": settings.llm_configured,
        "llm_base_url": settings.llm_base_url,
        "country_scope": "Côte d'Ivoire",
        "sector_scope": "Informatique & Solutions IT (Privé)",
        "collector_enabled": settings.collector_enabled,
        "collector_interval_minutes": settings.collector_interval_minutes,
        "notification_scan_enabled": settings.notification_scan_enabled,
        "notification_scan_interval_minutes": settings.notification_scan_interval_minutes,
    }


@router.get("/profile", response_model=CompanyProfileOut)
def get_company_profile(db: Session = Depends(get_db)) -> CompanyProfileOut:
    _require_database()
    profile = get_or_create_profile(db)
    return CompanyProfileOut.model_validate(profile)


@router.put("/profile", response_model=CompanyProfileOut)
def update_company_profile(
    payload: CompanyProfileUpdate, db: Session = Depends(get_db)
) -> CompanyProfileOut:
    _require_database()
    profile = get_or_create_profile(db)

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        if field in {"keywords", "sectors", "cities", "excluded_keywords"} and value is not None:
            cleaned = [item.strip() for item in value if item and item.strip()]
            setattr(profile, field, cleaned)
        else:
            setattr(profile, field, value)

    profile.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(profile)
    return CompanyProfileOut.model_validate(profile)


@router.post("/profile/rematch", response_model=MatchRunResponse)
def rematch_tenders(db: Session = Depends(get_db)) -> MatchRunResponse:
    _require_database()
    result = CompanyMatchingService(db).rematch_all()
    return MatchRunResponse(**result)
