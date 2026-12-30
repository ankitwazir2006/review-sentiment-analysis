from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

SentimentLabel = Literal["positive", "neutral", "negative"]
ReactionLabel = Literal[
    "happy",
    "satisfied",
    "neutral",
    "disappointed",
    "frustrated",
    "angry",
]


class ReviewRow(BaseModel):
    """Validated structured row for a single analyzed review."""

    review: str = Field(min_length=1)
    rating: Optional[float] = Field(default=None, ge=1.0, le=5.0)
    sentiment: SentimentLabel
    sentiment_score: float = Field(ge=-1.0, le=1.0)
    reaction: ReactionLabel

    @field_validator("review")
    @classmethod
    def review_must_not_be_blank(cls, value: str) -> str:
        # min_length=1 alone still accepts whitespace-only strings like "   ".
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("review must not be empty or whitespace")
        return cleaned
