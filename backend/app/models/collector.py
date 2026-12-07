from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class CollectorSource(Base):
    """Source de collecte automatisée d'appels d'offres (portail HTML ou flux RSS).

    Chaque source décrit comment atteindre une page publique et comment en extraire
    les appels d'offres. Pour une source ``html``, les sélecteurs CSS sont utilisés par
    Playwright ; pour une source ``rss``, le flux est lu directement (sans navigateur).
    """

    __tablename__ = "collector_sources"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False, unique=True)
    url: Mapped[str] = mapped_column(String(1000), nullable=False)
    source_type: Mapped[str] = mapped_column(String(20), default="html", nullable=False)

    # Sélecteurs CSS (uniquement pour source_type = "html")
    item_selector: Mapped[str | None] = mapped_column(String(300), nullable=True)
    title_selector: Mapped[str | None] = mapped_column(String(300), nullable=True)
    link_selector: Mapped[str | None] = mapped_column(String(300), nullable=True)
    reference_selector: Mapped[str | None] = mapped_column(String(300), nullable=True)
    organization_selector: Mapped[str | None] = mapped_column(String(300), nullable=True)
    published_selector: Mapped[str | None] = mapped_column(String(300), nullable=True)
    deadline_selector: Mapped[str | None] = mapped_column(String(300), nullable=True)

    # Valeurs par défaut appliquées aux appels d'offres collectés
    default_sector: Mapped[str] = mapped_column(
        String(120), default="IT & Solutions Numériques", nullable=False
    )
    default_country: Mapped[str] = mapped_column(
        String(80), default="Côte d'Ivoire", nullable=False
    )
    default_city: Mapped[str | None] = mapped_column(String(100), nullable=True)

    # Filtre optionnel : ne conserve que les avis dont l'intitulé contient au moins
    # un de ces mots-clés (séparés par des virgules). Utile pour les portails
    # généralistes (ex. DGMP) afin de rester dans le périmètre IT.
    filter_keywords: Mapped[str | None] = mapped_column(Text, nullable=True)

    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    # Dernier état d'exécution (observabilité)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    last_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_created_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )
