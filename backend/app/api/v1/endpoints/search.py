from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import check_database_connection, get_db
from app.models import CollectorSource
from app.schemas.collector import (
    CollectorRunRequest,
    CollectorRunResponse,
    CollectorSourceCreate,
    CollectorSourceListResponse,
    CollectorSourceOut,
    CollectorSourceUpdate,
)
from app.services.scraper import TenderCollectorService, collector_status

router = APIRouter(prefix="/search", tags=["Recherche & Collecte"])


def _require_database() -> None:
    if not check_database_connection():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Base de données PostgreSQL indisponible.",
        )


@router.get("/sources", response_model=CollectorSourceListResponse)
def list_configured_sources(db: Session = Depends(get_db)) -> CollectorSourceListResponse:
    availability = collector_status()

    if not check_database_connection():
        return CollectorSourceListResponse(
            items=[],
            total=0,
            active_sources=0,
            status="database_unavailable",
            message="Base de données PostgreSQL indisponible.",
            **availability,
        )

    sources = db.scalars(select(CollectorSource).order_by(CollectorSource.name)).all()
    return CollectorSourceListResponse(
        items=[CollectorSourceOut.model_validate(source) for source in sources],
        total=len(sources),
        active_sources=sum(1 for source in sources if source.active),
        status="ok",
        **availability,
    )


@router.post("/sources", status_code=status.HTTP_201_CREATED, response_model=CollectorSourceOut)
def create_collector_source(
    payload: CollectorSourceCreate, db: Session = Depends(get_db)
) -> CollectorSourceOut:
    _require_database()

    source = CollectorSource(**payload.model_dump())
    db.add(source)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Une source de collecte portant ce nom existe déjà.",
        ) from exc

    db.refresh(source)
    return CollectorSourceOut.model_validate(source)


@router.patch("/sources/{source_id}", response_model=CollectorSourceOut)
def update_collector_source(
    source_id: int, payload: CollectorSourceUpdate, db: Session = Depends(get_db)
) -> CollectorSourceOut:
    _require_database()

    source = db.get(CollectorSource, source_id)
    if source is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Source de collecte introuvable."
        )

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(source, field, value)

    if source.source_type == "html" and not (source.item_selector or "").strip():
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="item_selector est obligatoire pour une source HTML.",
        )

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Conflit sur le nom de la source de collecte.",
        ) from exc

    db.refresh(source)
    return CollectorSourceOut.model_validate(source)


@router.delete("/sources/{source_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_collector_source(source_id: int, db: Session = Depends(get_db)) -> None:
    _require_database()

    source = db.get(CollectorSource, source_id)
    if source is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Source de collecte introuvable."
        )
    db.delete(source)
    db.commit()


@router.post("/run", response_model=CollectorRunResponse)
def run_search_collector(
    payload: CollectorRunRequest | None = None, db: Session = Depends(get_db)
) -> CollectorRunResponse:
    _require_database()

    service = TenderCollectorService(db)
    result = service.collect_all(payload.source_ids if payload else None)
    return CollectorRunResponse(**result)


@router.get("/status")
def get_collector_status(db: Session = Depends(get_db)) -> dict:
    availability = collector_status()
    active_sources = 0
    if check_database_connection():
        active_sources = (
            db.scalar(
                select(func.count(CollectorSource.id)).where(CollectorSource.active.is_(True))
            )
            or 0
        )
    return {
        "collector_enabled": settings.collector_enabled,
        "collector_interval_minutes": settings.collector_interval_minutes,
        "active_sources": active_sources,
        **availability,
    }
