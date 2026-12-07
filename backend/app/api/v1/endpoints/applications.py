from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import check_database_connection, get_db
from app.models import Application, ApplicationStatus, Notification, Tender
from app.schemas.application import (
    ApplicationCreate,
    ApplicationListResponse,
    ApplicationOut,
    ApplicationUpdate,
    ChecklistItem,
)

router = APIRouter(prefix="/applications", tags=["Candidatures"])

DEFAULT_SUBMISSION_CHECKLIST = [
    {"id": "rccm_dfe", "label": "Pièces légales et fiscales (RCCM, DFE, Régularité)", "done": False},
    {"id": "cnps", "label": "Attestation CNPS à jour", "done": False},
    {"id": "tech_offer", "label": "Mémoire technique & architecture proposée", "done": False},
    {"id": "fin_offer", "label": "Offre financière (FCFA HT / TTC)", "done": False},
    {"id": "refs_cv", "label": "Références similaires & CV des experts IT", "done": False},
]


def _to_application_out(app: Application) -> ApplicationOut:
    raw_checklist = app.checklist or []
    checklist = [ChecklistItem(**item) for item in raw_checklist]
    return ApplicationOut(
        id=app.id,
        tender_id=app.tender_id,
        tender_title=app.tender.title if app.tender else f"AO #{app.tender_id}",
        tender_organization=app.tender.organization if app.tender else "—",
        status=app.status,
        checklist=checklist,
        notes=app.notes,
        submission_deadline=app.submission_deadline,
        submitted_at=app.submitted_at,
        owner_name=app.owner_name,
        created_at=app.created_at,
        updated_at=app.updated_at,
    )


@router.get("", response_model=ApplicationListResponse)
def list_applications(
    status_filter: ApplicationStatus | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
) -> ApplicationListResponse:
    if not check_database_connection():
        return ApplicationListResponse(items=[], total=0, status="database_unavailable")

    stmt = select(Application).options(selectinload(Application.tender))
    if status_filter is not None:
        stmt = stmt.where(Application.status == status_filter)

    apps = db.scalars(stmt.order_by(Application.updated_at.desc())).all()
    items = [_to_application_out(app) for app in apps]
    return ApplicationListResponse(items=items, total=len(items), status="ok")


@router.post("", status_code=status.HTTP_201_CREATED, response_model=ApplicationOut)
def create_application(payload: ApplicationCreate, db: Session = Depends(get_db)) -> ApplicationOut:
    if not check_database_connection():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Base de données PostgreSQL indisponible.",
        )

    tender = db.get(Tender, payload.tender_id)
    if tender is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Appel d'offres associé introuvable.",
        )

    checklist_data = (
        [item.model_dump() for item in payload.checklist]
        if payload.checklist is not None
        else [dict(item) for item in DEFAULT_SUBMISSION_CHECKLIST]
    )

    app = Application(
        tender_id=payload.tender_id,
        status=payload.status,
        checklist=checklist_data,
        notes=payload.notes,
        submission_deadline=payload.submission_deadline or tender.deadline_at,
        submitted_at=datetime.now(timezone.utc)
        if payload.status == ApplicationStatus.SUBMITTED
        else None,
        owner_name=payload.owner_name,
    )
    db.add(app)
    db.add(
        Notification(
            title="Nouvelle candidature créée",
            message=f"Dossier de soumission initialisé pour « {tender.title} ».",
            level="info",
        )
    )
    db.commit()
    db.refresh(app)
    # Recharger avec la relation tender
    app_with_tender = db.scalar(
        select(Application).options(selectinload(Application.tender)).where(Application.id == app.id)
    )
    assert app_with_tender is not None
    return _to_application_out(app_with_tender)


@router.patch("/{application_id}", response_model=ApplicationOut)
def update_application(
    application_id: int, payload: ApplicationUpdate, db: Session = Depends(get_db)
) -> ApplicationOut:
    app = db.scalar(
        select(Application)
        .options(selectinload(Application.tender))
        .where(Application.id == application_id)
    )
    if app is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Candidature introuvable.",
        )

    updates = payload.model_dump(exclude_unset=True)
    if "checklist" in updates and payload.checklist is not None:
        updates["checklist"] = [item.model_dump() for item in payload.checklist]

    for field, value in updates.items():
        setattr(app, field, value)

    if updates.get("status") == ApplicationStatus.SUBMITTED and app.submitted_at is None:
        app.submitted_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(app)
    return _to_application_out(app)


@router.delete("/{application_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_application(application_id: int, db: Session = Depends(get_db)) -> None:
    app = db.get(Application, application_id)
    if app is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Candidature introuvable.",
        )
    db.delete(app)
    db.commit()
