import json
import os
import re
from pathlib import Path

from dotenv import load_dotenv
from openai import APIStatusError, AuthenticationError, OpenAI, OpenAIError
from pydantic import ValidationError

# Allow importing both as a package (backend.llm) and as a script inside backend/.
try:
    from .models import ReviewRow
except ImportError:
    from models import ReviewRow

BATCH_SIZE = 20
ENV_PATH = Path(__file__).resolve().parent / ".env"

SYSTEM_PROMPT = """You are a strict review sentiment analyzer.
Analyze the JSON array of customer reviews provided by the user.

Return ONLY a valid JSON array with no extra text, explanation, or markdown code fences.
The array MUST contain exactly one object per input review, in the exact same order.

Each object MUST have exactly these keys:
- "review": the original review text unchanged
- "rating": a number from 1 to 5 ONLY if the review explicitly states a rating (for example "4/5" or "2 stars"); otherwise null. Never invent or guess a rating from tone.
- "sentiment": one of "positive", "neutral", or "negative"
- "sentiment_score": a float from -1.0 (most negative) to 1.0 (most positive)
- "reaction": strictly one of ["happy", "satisfied", "neutral", "disappointed", "frustrated", "angry"]
"""


class LLMError(RuntimeError):
    """Raised when the LLM call fails or returns unusable output."""


def _get_client_and_model() -> tuple[OpenAI, str]:
    # Load backend/.env explicitly so running from either repo root or backend/ works.
    load_dotenv(ENV_PATH)

    api_key = os.getenv("LLM_API_KEY", "").strip()
    if not api_key or api_key == "your-key-here":
        raise LLMError(
            "LLM_API_KEY is missing or still set to the placeholder value in backend/.env."
        )

    base_url = os.getenv("LLM_BASE_URL", "https://api.openai.com/v1").strip()
    model = os.getenv("LLM_MODEL", "gpt-4o-mini").strip()
    if not model:
        raise LLMError("LLM_MODEL is empty in backend/.env.")

    client = OpenAI(api_key=api_key, base_url=base_url)
    return client, model


def _strip_code_fences(raw_text: str) -> str:
    # Some models still wrap JSON in ```json ... ``` even when instructed not to.
    cleaned = raw_text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _format_api_error(exc: APIStatusError) -> str:
    # Gemini wraps errors in a JSON array, so the OpenAI SDK's default message hides the reason.
    body = exc.body
    if isinstance(body, list) and body and isinstance(body[0], dict):
        message = body[0].get("error", {}).get("message")
        if message:
            return f"HTTP {exc.status_code}: {message}"
    if isinstance(body, dict):
        message = body.get("error", {}).get("message")
        if message:
            return f"HTTP {exc.status_code}: {message}"
    return f"HTTP {exc.status_code}: {exc}"


def _call_llm(client: OpenAI, model: str, batch: list[str]) -> str:
    try:
        response = client.chat.completions.create(
            model=model,
            temperature=0,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": json.dumps(batch, ensure_ascii=False)},
            ],
        )
    except AuthenticationError as exc:
        raise LLMError(
            "Invalid LLM_API_KEY (401 Unauthorized). Check LLM_API_KEY and LLM_BASE_URL in backend/.env."
        ) from exc
    except APIStatusError as exc:
        raise LLMError(f"LLM API request failed ({_format_api_error(exc)}).") from exc
    except OpenAIError as exc:
        raise LLMError(f"LLM API request failed: {exc}") from exc

    content = response.choices[0].message.content if response.choices else None
    if not content:
        raise LLMError("LLM returned an empty response.")
    return content


def _parse_and_validate(raw_text: str, expected_count: int) -> list[ReviewRow]:
    cleaned = _strip_code_fences(raw_text)
    parsed = json.loads(cleaned)

    if not isinstance(parsed, list):
        raise LLMError("LLM output must be a JSON array.")

    if len(parsed) != expected_count:
        raise LLMError(
            f"LLM output count mismatch: expected {expected_count} items, got {len(parsed)}."
        )

    rows: list[ReviewRow] = []
    for index, item in enumerate(parsed):
        try:
            rows.append(ReviewRow.model_validate(item))
        except ValidationError as exc:
            raise LLMError(
                f"LLM output failed validation at item {index}: {exc}"
            ) from exc

    return rows


def _analyze_batch(client: OpenAI, model: str, batch: list[str]) -> list[ReviewRow]:
    # Retry once if the model produces malformed JSON, since LLM formatting occasionally glitches.
    for attempt in range(2):
        raw_text = _call_llm(client, model, batch)
        try:
            return _parse_and_validate(raw_text, expected_count=len(batch))
        except json.JSONDecodeError as exc:
            if attempt == 0:
                continue
            raise LLMError(f"LLM returned invalid JSON after retry: {exc}") from exc

    raise LLMError("Unexpected failure while analyzing review batch.")


def analyze_reviews(reviews: list[str]) -> list[ReviewRow]:
    """Analyze a list of review strings in batches of 20 and return validated ReviewRow objects."""
    if not reviews:
        return []

    client, model = _get_client_and_model()
    results: list[ReviewRow] = []

    for start in range(0, len(reviews), BATCH_SIZE):
        batch = reviews[start : start + BATCH_SIZE]
        results.extend(_analyze_batch(client, model, batch))

    return results
