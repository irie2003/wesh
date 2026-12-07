from datetime import datetime

from pydantic import BaseModel, ConfigDict


class ExtractedDeadlineOut(BaseModel):
    label: str
    date_text: str


class TenderAnalysisOut(BaseModel):
    id: int
    tender_id: int
    tender_title: str
    tender_organization: str
    tender_sector: str
    relevance_score: float | None = None
    summary: str | None = None
    key_requirements: list[str] = []
    eligibility_conditions: list[str] = []
    extracted_deadlines: list[ExtractedDeadlineOut] = []
    risks_and_alerts: list[str] = []
    model_used: str | None = None
    extraction_method: str | None = None
    analyzed_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AnalysisStatusResponse(BaseModel):
    llm_configured: bool
    llm_model: str
    ocr_pipeline_ready: bool
    analyses: list[TenderAnalysisOut]
