from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.application import ApplicationStatus


class ChecklistItem(BaseModel):
    id: str
    label: str
    done: bool = False


class ApplicationCreate(BaseModel):
    tender_id: int
    status: ApplicationStatus = ApplicationStatus.DRAFT
    checklist: list[ChecklistItem] | None = None
    notes: str | None = None
    submission_deadline: datetime | None = None
    owner_name: str | None = Field(default=None, max_length=150)


class ApplicationUpdate(BaseModel):
    status: ApplicationStatus | None = None
    checklist: list[ChecklistItem] | None = None
    notes: str | None = None
    submission_deadline: datetime | None = None
    owner_name: str | None = Field(default=None, max_length=150)


class ApplicationOut(BaseModel):
    id: int
    tender_id: int
    tender_title: str
    tender_organization: str
    status: ApplicationStatus
    checklist: list[ChecklistItem]
    notes: str | None = None
    submission_deadline: datetime | None = None
    submitted_at: datetime | None = None
    owner_name: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ApplicationListResponse(BaseModel):
    items: list[ApplicationOut]
    total: int
    status: str = "ok"
