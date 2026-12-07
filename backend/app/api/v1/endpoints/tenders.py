from datetime import datetime, timedelta, timezone
import re

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.database import check_database_connection, get_db
from app.models import Notification, Tender, TenderStatus
from app.schemas.tender import TenderCreate, TenderListResponse, TenderOut, TenderUpdate
from app.services.matching import CompanyMatchingService

router = APIRouter(prefix="/tenders", tags=["Appels d'offres"])


def _search_clause(token: str):
    """Clause ILIKE insensible aux accents pour un mot-clé, sur tous les champs utiles."""
    normalized = func.unaccent(f"%{token}%")
    return or_(
        func.unaccent(Tender.title).ilike(normalized),
        func.unaccent(Tender.organization).ilike(normalized),
        func.unaccent(Tender.reference).ilike(normalized),
        func.unaccent(func.coalesce(Tender.description, "")).ilike(normalized),
        func.unaccent(Tender.sector).ilike(normalized),
        func.unaccent(func.coalesce(Tender.city, "")).ilike(normalized),
        func.unaccent(Tender.country).ilike(normalized),
        func.unaccent(func.coalesce(Tender.source_name, "")).ilike(normalized),
    )


@router.get("", response_model=TenderListResponse)
def list_tenders(
    q: str | None = Query(
        default=None,
        description=(
            "Recherche multi-mots insensible aux accents sur le titre, l'organisme, "
            "la référence, la description, le secteur, la ville, le pays et la source."
        ),
    ),
    status_filter: TenderStatus | None = Query(default=None, alias="status"),
    sector: str | None = Query(default=None),
    country: str | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> TenderListResponse:
    if not check_database_connection():
        return TenderListResponse(items=[], total=0, status="database_unavailable")

    filters = []
    if q and q.strip():
        tokens = [token for token in re.split(r"\s+", q.strip()) if token]
        # Chaque mot-clé doit être présent (ET), dans au moins un champ (OU).
        filters.extend(_search_clause(token) for token in tokens)
    if status_filter is not None:
        filters.append(Tender.status == status_filter)
    if sector and sector.strip():
        filters.append(
            func.unaccent(Tender.sector).ilike(func.unaccent(f"%{sector.strip()}%"))
        )
    if country and country.strip():
        filters.append(
            func.unaccent(Tender.country).ilike(func.unaccent(f"%{country.strip()}%"))
        )

    stmt = select(Tender).options(selectinload(Tender.analysis))
    if filters:
        stmt = stmt.where(and_(*filters))

    total_stmt = select(func.count()).select_from(Tender)
    if filters:
        total_stmt = total_stmt.where(and_(*filters))
    total = db.scalar(total_stmt) or 0

    tenders = db.scalars(stmt.order_by(Tender.created_at.desc()).offset(skip).limit(limit)).all()
    items = [TenderOut.from_tender(t) for t in tenders]
    return TenderListResponse(items=items, total=total, status="ok")


@router.post("", status_code=status.HTTP_201_CREATED, response_model=TenderOut)
def create_tender(payload: TenderCreate, db: Session = Depends(get_db)) -> TenderOut:
    if not check_database_connection():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Base de données PostgreSQL indisponible.",
        )

    tender = Tender(**payload.model_dump())
    db.add(tender)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Un appel d'offres avec cette référence existe déjà.",
        ) from exc

    # Génère une notification si l'échéance est proche (<= 7 jours)
    if tender.deadline_at is not None:
        now = datetime.now(timezone.utc)
        deadline = (
            tender.deadline_at
            if tender.deadline_at.tzinfo is not None
            else tender.deadline_at.replace(tzinfo=timezone.utc)
        )
        if now <= deadline <= now + timedelta(days=7):
            db.add(
                Notification(
                    title="Échéance proche détectée",
                    message=f"L'appel d'offres « {tender.title} » arrive à échéance le {deadline.strftime('%d/%m/%Y')}.",
                    level="warning",
                )
            )

    CompanyMatchingService(db).apply_to_tender(tender, notify=True)

    db.commit()
    db.refresh(tender)
    return TenderOut.from_tender(tender)


@router.get("/{tender_id}", response_model=TenderOut)
def get_tender(tender_id: int, db: Session = Depends(get_db)) -> TenderOut:
    tender = db.scalar(
        select(Tender).options(selectinload(Tender.analysis)).where(Tender.id == tender_id)
    )
    if tender is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appel d'offres introuvable.")
    return TenderOut.from_tender(tender)


@router.patch("/{tender_id}", response_model=TenderOut)
def update_tender(tender_id: int, payload: TenderUpdate, db: Session = Depends(get_db)) -> TenderOut:
    tender = db.scalar(
        select(Tender).options(selectinload(Tender.analysis)).where(Tender.id == tender_id)
    )
    if tender is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appel d'offres introuvable.")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(tender, field, value)

    CompanyMatchingService(db).apply_to_tender(tender, notify=True)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Conflit sur la référence de l'appel d'offres.",
        ) from exc

    db.refresh(tender)
    return TenderOut.from_tender(tender)


@router.delete("/{tender_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tender(tender_id: int, db: Session = Depends(get_db)) -> None:
    tender = db.get(Tender, tender_id)
    if tender is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appel d'offres introuvable.")
    db.delete(tender)
    db.commit()
