from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class TenderAnalysis(Base):
    """Résultat d'analyse structurée produit par le moteur LLM (Qwen/Qwen3-8B)."""

    __tablename__ = "tender_analyses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    tender_id: Mapped[int] = mapped_column(
        ForeignKey("tenders.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    relevance_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    key_requirements: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    eligibility_conditions: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    extracted_deadlines: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True)
    risks_and_alerts: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    model_used: Mapped[str | None] = mapped_column(String(100), nullable=True)
    analyzed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=datetime.utcnow)

    tender: Mapped["Tender"] = relationship(back_populates="analysis")
