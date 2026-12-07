from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class CompanyProfileUpdate(BaseModel):
    company_name: str | None = Field(default=None, max_length=200)
    activities: str | None = None
    keywords: list[str] | None = None
    sectors: list[str] | None = None
    cities: list[str] | None = None
    excluded_keywords: list[str] | None = None
    min_match_score: int | None = Field(default=None, ge=0, le=100)


class CompanyProfileOut(BaseModel):
    id: int
    company_name: str
    activities: str
    keywords: list[str]
    sectors: list[str]
    cities: list[str]
    excluded_keywords: list[str]
    min_match_score: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class MatchRunResponse(BaseModel):
    scanned: int
    updated: int
    matched: int
    min_match_score: int
