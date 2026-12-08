from datetime import datetime
from pydantic import BaseModel, ConfigDict, EmailStr, Field

class TicketCreate(BaseModel):
    customer_name: str = Field(min_length=2, max_length=120)
    customer_email: EmailStr
    subject: str = Field(min_length=4, max_length=180)
    description: str = Field(min_length=10, max_length=5000)

class StatusUpdate(BaseModel):
    status: str

class ClassificationOut(BaseModel):
    category: str
    priority: str
    reason: str
    sentiment: str
    method: str

class TicketOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    reference: str
    customer_name: str
    customer_email: str
    subject: str
    description: str
    status: str
    created_at: datetime
    classification: ClassificationOut

class TicketList(BaseModel):
    items: list[TicketOut]
    total: int
