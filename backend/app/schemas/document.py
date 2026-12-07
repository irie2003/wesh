from datetime import datetime

from pydantic import BaseModel, ConfigDict


class CompanyDocumentOut(BaseModel):
    id: int
    title: str
    category: str
    filename: str
    expires_at: datetime | None = None
    uploaded_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CompanyDocumentListResponse(BaseModel):
    items: list[CompanyDocumentOut]
    total: int
    status: str = "ok"
