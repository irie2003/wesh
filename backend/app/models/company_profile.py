from datetime import datetime, timezone

from sqlalchemy import DateTime, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class CompanyProfile(Base):
    """Profil unique de l'entreprise utilisée pour le matching des appels d'offres."""

    __tablename__ = "company_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    company_name: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    activities: Mapped[str] = mapped_column(Text, default="", nullable=False)
    keywords: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    sectors: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    cities: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    excluded_keywords: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    min_match_score: Mapped[int] = mapped_column(Integer, default=40, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )
