from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Notification(Base):
    """Notification d'échéance, de nouvelle détection ou d'opportunité."""

    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    level: Mapped[str] = mapped_column(String(30), default="info")
    kind: Mapped[str] = mapped_column(String(40), default="info", nullable=False)

    # Clé d'unicité fonctionnelle : évite les doublons lors des scans répétés.
    dedup_key: Mapped[str | None] = mapped_column(
        String(200), nullable=True, unique=True, index=True
    )

    tender_id: Mapped[int | None] = mapped_column(
        ForeignKey("tenders.id", ondelete="SET NULL"), nullable=True, index=True
    )

    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=datetime.utcnow)
