import hashlib
import os
import re
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Iterator

# Allow importing both as a package (backend.db) and as a script inside backend/.
try:
    from .models import ReviewRow
except ImportError:
    from models import ReviewRow

MONTH_PATTERN = re.compile(r"^\d{4}-\d{2}$")


def _get_db_path() -> str:
    # Read dynamically so tests can point DB_PATH at a temp file after import.
    return os.getenv("DB_PATH", "feedback.db")


def _validate_month(month: str) -> str:
    cleaned = month.strip()
    if not MONTH_PATTERN.match(cleaned):
        raise ValueError(f"Invalid month '{month}'. Expected format YYYY-MM.")
    return cleaned


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def _get_connection() -> Iterator[sqlite3.Connection]:
    # sqlite3's connection context manager commits/rolls back but does not close,
    # so close explicitly to avoid leaked file locks (especially on Windows).
    conn = sqlite3.connect(_get_db_path())
    conn.row_factory = sqlite3.Row
    try:
        with conn:
            yield conn
    finally:
        conn.close()


def init_db() -> None:
    """Create the reviews and monthly_summary tables if they do not already exist."""
    with _get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS reviews (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                month TEXT NOT NULL,
                review TEXT NOT NULL,
                rating REAL,
                sentiment TEXT NOT NULL,
                sentiment_score REAL NOT NULL,
                reaction TEXT NOT NULL,
                review_hash TEXT NOT NULL UNIQUE,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_reviews_month
            ON reviews (month)
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS monthly_summary (
                month TEXT PRIMARY KEY,
                total_reviews INTEGER NOT NULL,
                positive_count INTEGER NOT NULL,
                neutral_count INTEGER NOT NULL,
                negative_count INTEGER NOT NULL,
                avg_rating REAL,
                avg_sentiment_score REAL NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )


def make_hash(month: str, review: str) -> str:
    """Create a deterministic SHA-256 hash to block duplicate reviews in the same month."""
    valid_month = _validate_month(month)
    raw = f"{valid_month}|{review.strip().lower()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _recompute_summary_on_conn(conn: sqlite3.Connection, month: str) -> None:
    row = conn.execute(
        """
        SELECT
            month,
            COUNT(*) AS total_reviews,
            SUM(CASE WHEN sentiment = 'positive' THEN 1 ELSE 0 END) AS positive_count,
            SUM(CASE WHEN sentiment = 'neutral' THEN 1 ELSE 0 END) AS neutral_count,
            SUM(CASE WHEN sentiment = 'negative' THEN 1 ELSE 0 END) AS negative_count,
            AVG(rating) AS avg_rating,
            AVG(sentiment_score) AS avg_sentiment_score
        FROM reviews
        WHERE month = ?
        GROUP BY month
        """,
        (month,),
    ).fetchone()

    if row is None:
        conn.execute("DELETE FROM monthly_summary WHERE month = ?", (month,))
        return

    avg_rating = round(row["avg_rating"], 4) if row["avg_rating"] is not None else None
    avg_score = round(row["avg_sentiment_score"], 4)
    updated_at = _utc_now_iso()

    conn.execute(
        """
        INSERT INTO monthly_summary (
            month,
            total_reviews,
            positive_count,
            neutral_count,
            negative_count,
            avg_rating,
            avg_sentiment_score,
            updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(month) DO UPDATE SET
            total_reviews = excluded.total_reviews,
            positive_count = excluded.positive_count,
            neutral_count = excluded.neutral_count,
            negative_count = excluded.negative_count,
            avg_rating = excluded.avg_rating,
            avg_sentiment_score = excluded.avg_sentiment_score,
            updated_at = excluded.updated_at
        """,
        (
            row["month"],
            row["total_reviews"],
            row["positive_count"],
            row["neutral_count"],
            row["negative_count"],
            avg_rating,
            avg_score,
            updated_at,
        ),
    )


def recompute_summary(month: str) -> None:
    """Recompute and upsert monthly_summary metrics for the given YYYY-MM month."""
    valid_month = _validate_month(month)
    with _get_connection() as conn:
        _recompute_summary_on_conn(conn, valid_month)


def save_reviews(month: str, rows: list[ReviewRow]) -> dict[str, int]:
    """Insert reviews (skipping duplicates) and update monthly_summary in one transaction."""
    valid_month = _validate_month(month)
    created_at = _utc_now_iso()
    saved = 0
    skipped = 0

    with _get_connection() as conn:
        for row in rows:
            review_hash = make_hash(valid_month, row.review)
            cursor = conn.execute(
                """
                INSERT OR IGNORE INTO reviews (
                    month,
                    review,
                    rating,
                    sentiment,
                    sentiment_score,
                    reaction,
                    review_hash,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    valid_month,
                    row.review,
                    row.rating,
                    row.sentiment,
                    row.sentiment_score,
                    row.reaction,
                    review_hash,
                    created_at,
                ),
            )
            if cursor.rowcount == 1:
                saved += 1
            else:
                skipped += 1

        # Recompute inside the same transaction so reviews and summary never drift out of sync.
        _recompute_summary_on_conn(conn, valid_month)

    return {"saved": saved, "skipped_duplicates": skipped}


def get_reviews(month: str) -> list[dict]:
    """Return all stored reviews for a given YYYY-MM month."""
    valid_month = _validate_month(month)
    with _get_connection() as conn:
        rows = conn.execute(
            """
            SELECT
                id,
                month,
                review,
                rating,
                sentiment,
                sentiment_score,
                reaction,
                review_hash,
                created_at
            FROM reviews
            WHERE month = ?
            ORDER BY id ASC
            """,
            (valid_month,),
        ).fetchall()
    return [dict(row) for row in rows]


def get_all_summaries() -> list[dict]:
    """Return monthly_summary rows ordered chronologically by month ascending."""
    with _get_connection() as conn:
        rows = conn.execute(
            """
            SELECT
                month,
                total_reviews,
                positive_count,
                neutral_count,
                negative_count,
                avg_rating,
                avg_sentiment_score,
                updated_at
            FROM monthly_summary
            ORDER BY month ASC
            """
        ).fetchall()
    return [dict(row) for row in rows]
