import os
import re
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

# Allow running via either `uvicorn backend.main:app` or `uvicorn main:app`.
try:
    from .db import get_all_summaries, get_reviews, init_db, save_reviews
    from .llm import LLMError, analyze_reviews
    from .models import ReviewRow
    from .pdf_utils import MAX_PDF_BYTES, PDFError, extract_text_from_pdf
except ImportError:
    from db import get_all_summaries, get_reviews, init_db, save_reviews
    from llm import LLMError, analyze_reviews
    from models import ReviewRow
    from pdf_utils import MAX_PDF_BYTES, PDFError, extract_text_from_pdf

ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(ENV_PATH)

MONTH_REGEX = re.compile(r"^\d{4}-\d{2}$")
MAX_TEXT_LENGTH = 50_000
MAX_REVIEWS = 200


class AnalyzeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_TEXT_LENGTH)
    month: str = Field(pattern=MONTH_REGEX.pattern)


class SaveRequest(BaseModel):
    month: str = Field(pattern=MONTH_REGEX.pattern)
    rows: list[ReviewRow] = Field(min_length=1)


def _get_allowed_origins() -> list[str]:
    raw = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173")
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


def _validate_month_or_400(month: str) -> str:
    cleaned = month.strip()
    if not MONTH_REGEX.match(cleaned):
        raise HTTPException(
            status_code=400,
            detail=f"Invalid month '{month}'. Expected format YYYY-MM.",
        )
    return cleaned


def _split_reviews(text: str) -> list[str]:
    # Normalize Windows/old-Mac newlines so blank-line detection behaves consistently.
    normalized = text.replace("\r\n", "\n").replace("\r", "\n").strip()
    if not normalized:
        return []

    paragraphs = [part.strip() for part in re.split(r"\n\s*\n+", normalized) if part.strip()]
    if len(paragraphs) > 1:
        return paragraphs

    return [line.strip() for line in normalized.splitlines() if line.strip()]


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Ensure SQLite tables exist before any request hits the API.
    init_db()
    yield


app = FastAPI(title="Review Sentiment Analyzer", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_get_allowed_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_: Request, exc: RequestValidationError):
    # Return HTTP 400 (instead of FastAPI's default 422) for a consistent bad-input contract.
    messages = []
    for err in exc.errors():
        loc = ".".join(str(part) for part in err.get("loc", []) if part != "body")
        msg = err.get("msg", "Invalid value")
        messages.append(f"{loc}: {msg}" if loc else msg)
    return JSONResponse(status_code=400, content={"detail": "; ".join(messages)})


@app.exception_handler(Exception)
async def unhandled_exception_handler(_: Request, __: Exception):
    # Never leak stack traces or environment secrets to API clients.
    return JSONResponse(status_code=500, content={"detail": "Internal server error."})


def _run_analysis(month: str, text: str) -> dict:
    reviews = _split_reviews(text)

    if not reviews:
        raise HTTPException(status_code=400, detail="Input text contains no reviews.")

    if len(reviews) > MAX_REVIEWS:
        raise HTTPException(
            status_code=400,
            detail=f"Too many reviews ({len(reviews)}). Maximum allowed per request is {MAX_REVIEWS}.",
        )

    try:
        rows = analyze_reviews(reviews)
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    return {
        "month": month,
        "count": len(rows),
        "rows": [row.model_dump() for row in rows],
    }


@app.post("/api/analyze")
def analyze_endpoint(payload: AnalyzeRequest):
    month = _validate_month_or_400(payload.month)
    return _run_analysis(month, payload.text)


@app.post("/api/analyze-pdf")
async def analyze_pdf_endpoint(
    file: UploadFile = File(...),
    month: str = Form(...),
):
    valid_month = _validate_month_or_400(month)

    filename = (file.filename or "").strip()
    if not filename.lower().endswith(".pdf"):
        await file.close()
        raise HTTPException(status_code=400, detail="Only .pdf files are supported.")

    try:
        # Read at most MAX_PDF_BYTES + 1 so oversized uploads fail without filling memory.
        file_bytes = await file.read(MAX_PDF_BYTES + 1)
    finally:
        await file.close()

    try:
        text = extract_text_from_pdf(file_bytes)
    except PDFError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if len(text) > MAX_TEXT_LENGTH:
        raise HTTPException(
            status_code=400,
            detail=f"Extracted PDF text is too long ({len(text)} chars). Maximum is {MAX_TEXT_LENGTH}.",
        )

    return _run_analysis(valid_month, text)


@app.post("/api/save")
def save_endpoint(payload: SaveRequest):
    month = _validate_month_or_400(payload.month)
    try:
        result = save_reviews(month, payload.rows)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "month": month,
        "saved": result["saved"],
        "skipped_duplicates": result["skipped_duplicates"],
    }


@app.get("/api/summary")
def summary_endpoint():
    return get_all_summaries()


@app.get("/api/reviews")
def reviews_endpoint(month: str = Query(..., description="Month in YYYY-MM format")):
    valid_month = _validate_month_or_400(month)
    return get_reviews(valid_month)
