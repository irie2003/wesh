from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from app.schemas.tender import TenderOut

ModuleState = Literal["ready", "unconfigured", "planned"]


class ModuleStatus(BaseModel):
    name: str
    state: ModuleState
    detail: str


class HealthResponse(BaseModel):
    status: str
    app_name: str
    environment: str
    database_connected: bool
    llm_configured: bool
    llm_model: str
    timestamp: datetime
    modules: list[ModuleStatus]


class DashboardSummaryResponse(BaseModel):
    total_tenders: int
    analyzed_tenders: int
    active_applications: int
    upcoming_deadlines: int
    company_documents_count: int
    unread_notifications_count: int
    matched_tenders_count: int = 0
    data_source: str


class MonthlyStatPoint(BaseModel):
    month: str
    detected: int
    analyzed: int


class SectorStatPoint(BaseModel):
    category: str
    count: int


class DashboardAnalyticsResponse(BaseModel):
    monthly_series: list[MonthlyStatPoint]
    sector_series: list[SectorStatPoint]
    recent_tenders: list[TenderOut]
    recommended_tenders: list[TenderOut]
    upcoming_deadlines: list[TenderOut]
    data_source: str


class NotImplementedModuleResponse(BaseModel):
    module: str
    implemented: bool = False
    message: str
