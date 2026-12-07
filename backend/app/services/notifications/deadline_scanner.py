"""Scan des échéances proches et génération de notifications idempotentes."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.models import Notification, Tender, TenderStatus


class DeadlineNotificationService:
    """Crée une notification par échéance, sans jamais créer de doublon."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def scan(self, horizon_days: int | None = None) -> dict:
        horizon = horizon_days if horizon_days is not None else settings.notification_deadline_days
        horizon = max(1, min(int(horizon), 365))

        now = datetime.now(timezone.utc)
        limit = now + timedelta(days=horizon)

        tenders = self.db.scalars(
            select(Tender)
            .where(
                Tender.deadline_at.is_not(None),
                Tender.deadline_at >= now,
                Tender.deadline_at <= limit,
                Tender.status != TenderStatus.ARCHIVED,
            )
            .order_by(Tender.deadline_at.asc())
        ).all()

        created = 0
        skipped = 0

        for tender in tenders:
            deadline = tender.deadline_at
            if deadline is None:
                continue
            if deadline.tzinfo is None:
                deadline = deadline.replace(tzinfo=timezone.utc)

            dedup_key = f"deadline:{tender.id}:{deadline.date().isoformat()}"
            already_exists = self.db.scalar(
                select(Notification.id).where(Notification.dedup_key == dedup_key)
            )
            if already_exists is not None:
                skipped += 1
                continue

            days_left = (deadline - now).total_seconds() / 86400
            if days_left <= 2:
                level = "critical"
            elif days_left <= 7:
                level = "warning"
            else:
                level = "info"

            self.db.add(
                Notification(
                    title="Échéance proche",
                    message=(
                        f"L'appel d'offres « {tender.title} » arrive à échéance le "
                        f"{deadline.strftime('%d/%m/%Y à %H:%M')} "
                        f"({max(0, int(days_left))} jour(s) restant(s))."
                    ),
                    level=level,
                    kind="deadline",
                    tender_id=tender.id,
                    dedup_key=dedup_key,
                )
            )
            created += 1

        self.db.commit()
        return {
            "scanned": len(tenders),
            "created": created,
            "skipped": skipped,
            "horizon_days": horizon,
        }


def run_deadline_scan_once(horizon_days: int | None = None) -> dict:
    """Exécute un scan avec sa propre session (utilisé par la tâche de fond)."""
    db = SessionLocal()
    try:
        return DeadlineNotificationService(db).scan(horizon_days=horizon_days)
    finally:
        db.close()
