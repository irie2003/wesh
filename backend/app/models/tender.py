from datetime import datetime, timezone
from enum import Enum
from typing import TYPE_CHECKING

from sqlalchemy import DateTime, Enum as SQLEnum, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

if TYPE_CHECKING:
    from app.models.analysis import TenderAnalysis
    from app.models.application import Application


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TenderStatus(str, Enum):
    DETECTED = "detected"
    ANALYZED = "analyzed"
    QUALIFIED = "qualified"
    ARCHIVED = "archived"


class Tender(Base):
    """Appel d'offres privé IT détecté ou importé dans la plateforme."""

    __tablename__ = "tenders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    reference: Mapped[str | None] = mapped_column(String(100), unique=True, nullable=True)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    organization: Mapped[str] = mapped_column(String(200), nullable=False)
    sector: Mapped[str] = mapped_column(String(120), default="IT & Solutions Numériques")
    country: Mapped[str] = mapped_column(String(80), default="Côte d'Ivoire")
    city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    source_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    source_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    estimated_budget: Mapped[str | None] = mapped_column(String(120), nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deadline_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    status: Mapped[TenderStatus] = mapped_column(
        SQLEnum(
            TenderStatus,
            name="tenderstatus",
            values_callable=lambda enum_cls: [member.value for member in enum_cls],
        ),
        default=TenderStatus.DETECTED,
        nullable=False,
    )
    match_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    match_reasons: Mapped[list | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )

    attachments: Mapped[list["TenderAttachment"]] = relationship(
        back_populates="tender", cascade="all, delete-orphan"
    )
    analysis: Mapped["TenderAnalysis | None"] = relationship(
        back_populates="tender", uselist=False, cascade="all, delete-orphan"
    )
    applications: Mapped[list["Application"]] = relationship(
        back_populates="tender", cascade="all, delete-orphan"
    )


class TenderAttachment(Base):
    """Document associé à un appel d'offres (TdR, DAO, annexes)."""

    __tablename__ = "tender_attachments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    tender_id: Mapped[int] = mapped_column(ForeignKey("tenders.id", ondelete="CASCADE"), nullable=False)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    mime_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    extracted_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    tender: Mapped["Tender"] = relationship(back_populates="attachments")
