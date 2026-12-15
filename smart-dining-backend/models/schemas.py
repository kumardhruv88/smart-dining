from typing import Any, Optional, Union

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    message: str = Field(..., max_length=2000)
    sessionId: str = Field(..., min_length=1, max_length=100)
    tableId: str = Field(..., min_length=1, max_length=20)
    preferences: dict = {}
    cartSummary: Union[dict, list] = {}
    timeOfDay: str = "lunch"
    language: Optional[str] = Field(None, max_length=20)  # guest's picked language; overrides detection


class Suggestion(BaseModel):
    itemId: str
    name: str
    price: float
    reason: str = ""
    imageUrl: str = ""
    veg: Optional[bool] = None          # drives the 🟩/🟥 food-type marker in the UI
    bestseller: bool = False
    description: str = ""


class ChatResponse(BaseModel):
    message: str
    suggestions: list[Suggestion] = []
    action: Optional[str] = None  # "cart_updated" | "redirect:/path" | "call_waiter"
    agentUsed: str = ""
    upsellSuggestion: Optional[str] = None
    redirectUrl: Optional[str] = None
    clearCart: bool = False
    quickReplies: list[str] = []   # tappable follow-ups rendered under the reply
    traceId: str = ""


class NLUResult(BaseModel):
    intent: str
    preferences: dict = {}
    language_detected: str = "english"
    raw_text: str = ""
    entities: dict[str, Any] = {}
