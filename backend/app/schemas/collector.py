from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

SourceType = Literal["html", "rss"]


class CollectorSourceBase(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    url: str = Field(min_length=5, max_length=1000)
    source_type: SourceType = "html"

    item_selector: str | None = Field(default=None, max_length=300)
    title_selector: str | None = Field(default=None, max_length=300)
    link_selector: str | None = Field(default=None, max_length=300)
    reference_selector: str | None = Field(default=None, max_length=300)
    organization_selector: str | None = Field(default=None, max_length=300)
    published_selector: str | None = Field(default=None, max_length=300)
    deadline_selector: str | None = Field(default=None, max_length=300)

    default_sector: str = Field(default="IT & Solutions Numériques", max_length=120)
    default_country: str = Field(default="Côte d'Ivoire", max_length=80)
    default_city: str | None = Field(default=None, max_length=100)
    filter_keywords: str | None = Field(
        default=None,
        max_length=1000,
        description=(
            "Mots-clés séparés par des virgules ; si renseigné, seuls les avis dont "
            "l'intitulé contient au moins un de ces mots sont conservés."
        ),
    )
    active: bool = True


class CollectorSourceCreate(CollectorSourceBase):
    @model_validator(mode="after")
    def _require_selector_for_html(self) -> "CollectorSourceCreate":
        if self.source_type == "html" and not (self.item_selector or "").strip():
            raise ValueError(
                "item_selector est obligatoire pour une source HTML "
                "(sélecteur CSS de chaque appel d'offres)."
            )
        return self


class CollectorSourceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    url: str | None = Field(default=None, min_length=5, max_length=1000)
    source_type: SourceType | None = None
    item_selector: str | None = Field(default=None, max_length=300)
    title_selector: str | None = Field(default=None, max_length=300)
    link_selector: str | None = Field(default=None, max_length=300)
    reference_selector: str | None = Field(default=None, max_length=300)
    organization_selector: str | None = Field(default=None, max_length=300)
    published_selector: str | None = Field(default=None, max_length=300)
    deadline_selector: str | None = Field(default=None, max_length=300)
    default_sector: str | None = Field(default=None, max_length=120)
    default_country: str | None = Field(default=None, max_length=80)
    default_city: str | None = Field(default=None, max_length=100)
    filter_keywords: str | None = Field(default=None, max_length=1000)
    active: bool | None = None


class CollectorSourceOut(CollectorSourceBase):
    id: int
    last_run_at: datetime | None = None
    last_status: str | None = None
    last_message: str | None = None
    last_created_count: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CollectorSourceListResponse(BaseModel):
    items: list[CollectorSourceOut]
    total: int
    active_sources: int
    playwright_installed: bool
    browser_installed: bool
    http_fallback_installed: bool = False
    status: str = "ok"
    message: str | None = None


class CollectorRunRequest(BaseModel):
    source_ids: list[int] | None = Field(
        default=None, description="Si fourni, ne collecte que ces sources."
    )


class CollectorSourceResult(BaseModel):
    source_id: int
    source_name: str
    fetched: int
    created: int
    skipped: int
    expired: int = 0
    filtered: int = 0
    status: Literal["success", "partial", "error"]
    message: str | None = None


class CollectorRunResponse(BaseModel):
    results: list[CollectorSourceResult]
    total_fetched: int
    total_created: int
    total_skipped: int
    total_expired: int = 0
    total_filtered: int = 0
    status: str = "ok"
    message: str | None = None
