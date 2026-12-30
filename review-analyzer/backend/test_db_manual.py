import json
import os
import tempfile
from pathlib import Path

from db import get_all_summaries, get_reviews, init_db, save_reviews
from models import ReviewRow

SAMPLE_MONTH = "2026-11"

SAMPLE_ROWS = [
    ReviewRow(
        review="Loved the fast shipping and build quality. 5/5!",
        rating=5.0,
        sentiment="positive",
        sentiment_score=0.95,
        reaction="happy",
    ),
    ReviewRow(
        review="Solid product for the price. 4/5.",
        rating=4.0,
        sentiment="positive",
        sentiment_score=0.7,
        reaction="satisfied",
    ),
    ReviewRow(
        review="It works as expected, nothing extraordinary.",
        rating=None,
        sentiment="neutral",
        sentiment_score=0.05,
        reaction="neutral",
    ),
    ReviewRow(
        review="Stopped working after two days. Very frustrating.",
        rating=1.0,
        sentiment="negative",
        sentiment_score=-0.85,
        reaction="frustrated",
    ),
    ReviewRow(
        review="Packaging arrived slightly dented, item was fine.",
        rating=None,
        sentiment="neutral",
        sentiment_score=-0.1,
        reaction="disappointed",
    ),
]


def main() -> None:
    with tempfile.TemporaryDirectory() as tmp_dir:
        temp_db = Path(tmp_dir) / "test_feedback.db"
        os.environ["DB_PATH"] = str(temp_db)

        init_db()

        first_save = save_reviews(SAMPLE_MONTH, SAMPLE_ROWS)
        print("First save:", first_save)

        second_save = save_reviews(SAMPLE_MONTH, SAMPLE_ROWS)
        print("Second save:", second_save)

        stored_reviews = get_reviews(SAMPLE_MONTH)
        print(f"Total stored reviews for {SAMPLE_MONTH}: {len(stored_reviews)}")

        summaries = get_all_summaries()
        print("Monthly summary:")
        print(json.dumps(summaries, indent=2))

        assert first_save == {"saved": 5, "skipped_duplicates": 0}
        assert second_save == {"saved": 0, "skipped_duplicates": 5}
        assert len(stored_reviews) == 5
        assert len(summaries) == 1
        assert summaries[0]["avg_rating"] == round((5.0 + 4.0 + 1.0) / 3, 4)


if __name__ == "__main__":
    main()
