from pydantic import BaseModel


class Mention(BaseModel):
    user: str
    text: str


class Decision(BaseModel):
    action: str  # post|reply|ignore
    reason: str
    content: str | None = None
