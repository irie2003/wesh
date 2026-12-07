from datetime import datetime

from pydantic import BaseModel, ConfigDict


class NotificationOut(BaseModel):
    id: int
    title: str
    message: str
    level: str
    kind: str = "info"
    tender_id: int | None = None
    is_read: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DeadlineScanResponse(BaseModel):
    scanned: int
    created: int
    skipped: int
    horizon_days: int


class NotificationListResponse(BaseModel):
    items: list[NotificationOut]
    unread_count: int
    status: str = "ok"
