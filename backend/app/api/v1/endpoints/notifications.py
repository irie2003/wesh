from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.database import check_database_connection, get_db
from app.models import Notification
from app.schemas.notification import (
    DeadlineScanResponse,
    NotificationListResponse,
    NotificationOut,
)
from app.services.notifications import DeadlineNotificationService

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("", response_model=NotificationListResponse)
def list_notifications(db: Session = Depends(get_db)) -> NotificationListResponse:
    if not check_database_connection():
        return NotificationListResponse(items=[], unread_count=0, status="database_unavailable")

    items = db.scalars(select(Notification).order_by(Notification.created_at.desc()).limit(50)).all()
    unread_count = (
        db.scalar(select(func.count(Notification.id)).where(Notification.is_read.is_(False))) or 0
    )
    return NotificationListResponse(
        items=[NotificationOut.model_validate(item) for item in items],
        unread_count=unread_count,
        status="ok",
    )


@router.patch("/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(notification_id: int, db: Session = Depends(get_db)) -> NotificationOut:
    notif = db.get(Notification, notification_id)
    if notif is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification introuvable.")
    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return NotificationOut.model_validate(notif)


@router.post("/mark-all-read")
def mark_all_notifications_read(db: Session = Depends(get_db)) -> dict[str, int]:
    if not check_database_connection():
        return {"updated": 0}
    result = db.execute(update(Notification).where(Notification.is_read.is_(False)).values(is_read=True))
    db.commit()
    return {"updated": result.rowcount or 0}


@router.post("/scan-deadlines", response_model=DeadlineScanResponse)
def scan_deadlines(
    horizon_days: int | None = Query(
        default=None,
        ge=1,
        le=365,
        description="Fenêtre de scan en jours (par défaut NOTIFICATION_DEADLINE_DAYS).",
    ),
    db: Session = Depends(get_db),
) -> DeadlineScanResponse:
    if not check_database_connection():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Base de données PostgreSQL indisponible.",
        )

    result = DeadlineNotificationService(db).scan(horizon_days=horizon_days)
    return DeadlineScanResponse(**result)
