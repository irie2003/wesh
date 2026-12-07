from typing import Literal

from pydantic import BaseModel, Field


class ChatHistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1)


class AssistantChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=6000)
    tender_id: int | None = None
    history: list[ChatHistoryItem] = Field(default_factory=list)


class AssistantChatResponse(BaseModel):
    reply: str
    model_used: str
    tender_id: int | None = None
    context_used: bool
