from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.tender import TenderStatus


class TenderBase(BaseModel):
    reference: str | None = Field(default=None, max_length=100)
    title: str = Field(min_length=3, max_length=300)
    organization: str = Field(min_length=2, max_length=200)
    sector: str = Field(default="IT & Solutions Numériques", max_length=120)
    country: str = Field(default="Côte d'Ivoire", max_length=80)
    city: str | None = Field(default=None, max_length=100)
    source_name: str | None = Field(default=None, max_length=150)
    source_url: str | None = Field(default=None, max_length=500)
    description: str | None = None
    estimated_budget: str | None = Field(default=None, max_length=120)
    published_at: datetime | None = None
    deadline_at: datetime | None = None
    status: TenderStatus = TenderStatus.DETECTED


class TenderCreate(TenderBase):
    pass


class TenderUpdate(BaseModel):
    reference: str | None = Field(default=None, max_length=100)
    title: str | None = Field(default=None, min_length=3, max_length=300)
    organization: str | None = Field(default=None, min_length=2, max_length=200)
    sector: str | None = Field(default=None, max_length=120)
    country: str | None = Field(default=None, max_length=80)
    city: str | None = Field(default=None, max_length=100)
    source_name: str | None = Field(default=None, max_length=150)
    source_url: str | None = Field(default=None, max_length=500)
    description: str | None = None
    estimated_budget: str | None = Field(default=None, max_length=120)
    published_at: datetime | None = None
    deadline_at: datetime | None = None
    status: TenderStatus | None = None


class TenderOut(TenderBase):
    id: int
    relevance_score: float | None = None
    match_score: int | None = None
    match_reasons: list[str] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @classmethod
    def from_tender(cls, tender) -> "TenderOut":
        analysis = getattr(tender, "analysis", None)
        return cls(
            id=tender.id,
            reference=tender.reference,
            title=tender.title,
            organization=tender.organization,
            sector=tender.sector,
            country=tender.country,
            city=tender.city,
            source_name=tender.source_name,
            source_url=tender.source_url,
            description=tender.description,
            estimated_budget=tender.estimated_budget,
            published_at=tender.published_at,
            deadline_at=tender.deadline_at,
            status=tender.status,
            relevance_score=analysis.relevance_score if analysis else None,
            match_score=tender.match_score,
            match_reasons=list(tender.match_reasons or []),
            created_at=tender.created_at,
            updated_at=tender.updated_at,
        )


class TenderListResponse(BaseModel):
    items: list[TenderOut]
    total: int
    status: str = "ok"
