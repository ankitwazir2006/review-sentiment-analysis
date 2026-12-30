# Review Sentiment Analyzer

A full-stack web app that turns raw customer reviews into structured sentiment data using an LLM, lets you review and edit every row before saving, stores approved reviews in SQLite, and visualizes monthly trends with interactive charts.

## Screenshots

### 1. Add reviews
Choose a month, then paste reviews or upload a PDF.

![Upload screen](review-analyzer/doc/upload.png)

### 2. Check the results
Edit ratings, sentiment and reactions, or delete rows before saving.

![Preview results](review-analyzer/doc/preview.png)

### 3. Track trends
Compare sentiment across months and explore reactions.

![Dashboard](review-analyzer/doc/dashboard.png)


## What It Does

You pick a month (`YYYY-MM`), paste a batch of customer reviews, and click **Analyze**. The backend sends the reviews to an LLM (configured via any OpenAI-compatible API — currently defaulting to Google Gemini) to extract structured JSON rows containing:

- `review` — original review text
- `rating` — numeric rating `1`–`5`, or `null` when not explicitly stated (never invented)
- `sentiment` — `"positive"`, `"neutral"`, or `"negative"`
- `sentiment_score` — float from `-1.0` to `1.0`
- `reaction` — one of `"happy"`, `"satisfied"`, `"neutral"`, `"disappointed"`, `"frustrated"`, `"angry"`

Results come back as a preview without writing to the database. You can edit ratings, change sentiment/reaction dropdowns, delete rows, or discard the batch. Only when you click **Save** are the rows inserted into SQLite and rolled into the `monthly_summary` table that powers the dashboard charts.

## Features

- **Human-in-the-loop preview** — `/api/analyze` never writes to SQLite; edits happen before `/api/save`.
- **Editable preview table** — inline rating input (`1`–`5` or blank for `null`), sentiment and reaction dropdowns, color-coded sentiment cells, and per-row delete.
- **Duplicate protection** — SHA-256 `review_hash` of `month + "|" + review.strip().lower()` blocks duplicate inserts in the same month and reports saved vs. skipped counts.
- **Atomic monthly rollups** — `monthly_summary` is recomputed via `GROUP BY month` and upserted in the same SQLite transaction as every save.
- **Interactive dashboard** — Recharts bar chart (sentiment counts per month), line chart (average sentiment score from `-1` to `1`), month dropdown, reaction breakdown pie chart, and reviews table.
- **Strict validation & safe errors** — Pydantic validates all request bodies and all LLM output; API keys stay exclusively on the backend; parameterized SQL (`?`) is used everywhere; errors return clean HTTP `400`/`502`/`500` responses without leaking stack traces or keys.
- **Provider-agnostic LLM client** — uses the OpenAI-compatible Python SDK configured via `.env` (works with Gemini, OpenAI, Groq, OpenRouter, Ollama, etc.).
- **PDF upload support** — upload text-based `.pdf` files (up to 10 MB) via `POST /api/analyze-pdf` using `pdfplumber`, returning preview rows without saving.

## Tech Stack

- **Frontend:** React 19, Vite 8, Tailwind CSS v4 (app shell, UI primitives, and `UploadForm`), plain CSS (`App.css` for `PreviewTable` and `Dashboard`), Recharts
- **Backend:** Python, FastAPI, Uvicorn, Pydantic v2, `pdfplumber`, `python-dotenv`, `openai` SDK (OpenAI-compatible endpoint; tested with Google Gemini `gemini-3.5-flash-lite`)
- **Database:** SQLite via Python's built-in `sqlite3`
- **Testing & Tooling:** `oxlint`, `pytest` & `httpx` (installed in `backend/requirements.txt`), manual test scripts (`test_llm_manual.py`, `test_db_manual.py`)

## Architecture & Data Flow

```mermaid
flowchart LR
    U["Browser (React + Vite :5173)"] -->|"POST /api/analyze or /api/analyze-pdf"| A["FastAPI (:8000)"]
    A -->|"Batches of 20 (temp 0)"| L["LLM API (OpenAI-compatible)"]
    L -->|"JSON array -> Pydantic ReviewRow"| A
    A -->|"Preview JSON (not saved)"| U
    U -->|"Edit & click Save (POST /api/save)"| A
    A -->|"Single transaction: INSERT OR IGNORE + upsert summary"| D[("SQLite feedback.db")]
    U -->|"GET /api/summary & /api/reviews"| A
    A -->|"Parameterized SELECT"| D
```

Key design choices:
- **Backend-only LLM calls:** the API key never touches frontend code or browser requests.
- **Analyze vs. save split:** users inspect and correct model output before anything reaches SQLite.
- **Single `reviews` table:** partitioned logically with a `month` column and indexed on `month`, rather than creating one table per month.

## Project Structure

```text
review-analyzer/
├── .env.example
├── .gitignore
├── LICENSE
├── README.md
├── backend/
│   ├── .env                  # Local secrets (gitignored)
│   ├── db.py                 # SQLite schema, hashing, save + atomic summary recompute
│   ├── llm.py                # Batched LLM extraction, fence stripping, retry, validation
│   ├── main.py               # FastAPI app, CORS, routes, error handlers
│   ├── models.py             # Pydantic ReviewRow schema
│   ├── pdf_utils.py          # pdfplumber text extraction and PDF validation
│   ├── requirements.txt
│   ├── test_db_manual.py     # Temp-DB verification script
│   └── test_llm_manual.py    # 6-review live LLM verification script
└── frontend/
    ├── .env                  # VITE_API_URL (gitignored)
    ├── index.html            # Loads Inter font
    ├── package.json
    ├── vite.config.js        # React + @tailwindcss/vite
    └── src/
        ├── api.js            # fetch wrappers reading VITE_API_URL
        ├── App.css           # Plain CSS for PreviewTable and Dashboard
        ├── App.jsx           # App shell, tabs, summary fetch state
        ├── index.css         # Tailwind v4 @theme design tokens
        ├── main.jsx
        └── components/
            ├── Dashboard.jsx
            ├── PreviewTable.jsx
            ├── UploadForm.jsx
            └── ui/
                ├── Badge.jsx
                ├── Button.jsx
                ├── Card.jsx
                └── Spinner.jsx
```

## Setup

### Prerequisites
- Python 3.10+ (tested on Python 3.13)
- Node.js 18+ and npm (tested on Node 22)
- An API key for an OpenAI-compatible LLM provider (defaults are configured for Google Gemini)

### 1. Backend Setup

**Windows (PowerShell)**
```powershell
cd review-analyzer
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
copy .env.example backend\.env
```

**Mac / Linux**
```bash
cd review-analyzer
python3 -m venv venv
source venv/bin/activate
pip install -r backend/requirements.txt
cp .env.example backend/.env
```

Edit `backend/.env` and set your real `LLM_API_KEY` (never commit this file).

Start the API server from `review-analyzer/`:
```powershell
# Windows (PowerShell)
.\venv\Scripts\python.exe -m uvicorn backend.main:app --reload
```
```bash
# Mac / Linux (with venv activated)
uvicorn backend.main:app --reload
```

- API base URL: `http://127.0.0.1:8000`
- Interactive Swagger docs: `http://127.0.0.1:8000/docs`

*(Optional manual checks from `review-analyzer/`)*:
```bash
python backend/test_db_manual.py
python backend/test_llm_manual.py
```

### 2. Frontend Setup

Open a second terminal:
```bash
cd review-analyzer/frontend
npm install
```

Create `frontend/.env`:
```env
VITE_API_URL=http://localhost:8000
```

Start the dev server:
```bash
npm run dev -- --open
```

- App URL: `http://localhost:5173`

Other useful frontend scripts:
```bash
npm run lint
npm run build
```

## Environment Variables

### Backend (`backend/.env`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `LLM_API_KEY` | Yes | — | Secret API key for your LLM provider (read only by the backend). |
| `LLM_BASE_URL` | No | `https://api.openai.com/v1` | OpenAI-compatible base URL. `.env.example` sets Google Gemini's `https://generativelanguage.googleapis.com/v1beta/openai/`. |
| `LLM_MODEL` | No | `gpt-4o-mini` | Model ID to call. `.env.example` sets `gemini-3.5-flash-lite`. |
| `DB_PATH` | No | `feedback.db` | SQLite database file path (relative to the working directory where `uvicorn` starts unless absolute). |
| `ALLOWED_ORIGINS` | No | `http://localhost:5173` | Comma-separated CORS allowed origins. |

### Frontend (`frontend/.env`)

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `VITE_API_URL` | No | `http://localhost:8000` | Base URL for FastAPI backend calls in `src/api.js`. Restart Vite after editing. |

## API Endpoints

All endpoints return JSON. Bad inputs (including Pydantic validation errors) return HTTP `400`, LLM failures return HTTP `502`, and unexpected server errors return a generic HTTP `500`.

### `POST /api/analyze`

Splits pasted text into reviews (by blank lines when present, otherwise by single line), drops empty entries, caps at 200 reviews (text length `1`–`50,000` characters), runs the LLM in batches of 20, and returns validated rows **without saving**.

Request:
```json
{
  "month": "2026-12",
  "text": "Fast shipping and great sound! 5/5.\n\nGreat food, terrible service."
}
```

Response (`200 OK`):
```json
{
  "month": "2026-12",
  "count": 2,
  "rows": [
    {
      "review": "Fast shipping and great sound! 5/5.",
      "rating": 5.0,
      "sentiment": "positive",
      "sentiment_score": 0.9,
      "reaction": "happy"
    },
    {
      "review": "Great food, terrible service.",
      "rating": null,
      "sentiment": "neutral",
      "sentiment_score": 0.0,
      "reaction": "neutral"
    }
  ]
}
```

### `POST /api/save`

Re-validates `month` and every row with `ReviewRow`, inserts with `INSERT OR IGNORE` (skipping duplicates in the same month), and recomputes `monthly_summary` in the same transaction.

Request:
```json
{
  "month": "2026-12",
  "rows": [
    {
      "review": "Fast shipping and great sound! 5/5.",
      "rating": 5.0,
      "sentiment": "positive",
      "sentiment_score": 0.9,
      "reaction": "happy"
    }
  ]
}
```

Response (`200 OK`):
```json
{
  "month": "2026-12",
  "saved": 1,
  "skipped_duplicates": 0
}
```

### `GET /api/summary`

Returns all `monthly_summary` rows ordered by `month` ascending.

Response (`200 OK`):
```json
[
  {
    "month": "2026-12",
    "total_reviews": 5,
    "positive_count": 1,
    "neutral_count": 3,
    "negative_count": 1,
    "avg_rating": 4.0,
    "avg_sentiment_score": 0.02,
    "updated_at": "2026-12-26T10:00:23.205959+00:00"
  }
]
```

### `GET /api/reviews?month=YYYY-MM`

Returns all saved reviews for the specified month ordered by `id` ascending. Returns HTTP `400` if `month` is missing or does not match `^\d{4}-\d{2}$`.

Response (`200 OK`):
```json
[
  {
    "id": 1,
    "month": "2026-12",
    "review": "Fast shipping and great sound! 5/5.",
    "rating": 5.0,
    "sentiment": "positive",
    "sentiment_score": 0.9,
    "reaction": "happy",
    "review_hash": "e3b0c44298fc1c149afbf4c8996fb924...",
    "created_at": "2026-12-26T10:00:23.205959+00:00"
  }
]
```

### `POST /api/analyze-pdf`

Accepts `multipart/form-data` with a `.pdf` `file` (max 10 MB) and `month` (`YYYY-MM`). Extracts text with `pdfplumber`, checks the PDF header and text length (`<= 50,000` chars), splits and caps at 200 reviews, runs the LLM in batches of 20, and returns the same `{month, count, rows}` preview JSON **without saving**.

Returns HTTP `400` for non-`.pdf` extensions, invalid/corrupted/password-protected files, empty files, oversized files, or scanned/image-only PDFs with no embedded text.

## Database Schema

Two tables in SQLite (`feedback.db`):

- **`reviews`**: `id` (PK), `month` (indexed), `review`, `rating` (nullable `REAL`), `sentiment`, `sentiment_score`, `reaction`, `review_hash` (`UNIQUE`), `created_at`
- **`monthly_summary`**: `month` (PK), `total_reviews`, `positive_count`, `neutral_count`, `negative_count`, `avg_rating` (nullable `REAL`, ignores `NULL` ratings), `avg_sentiment_score`, `updated_at`

## Limitations

- **Scanned PDFs:** image-only/scanned PDFs have no embedded text layer and return HTTP `400` (OCR is not implemented).
- **SQLite on hosted platforms:** many serverless and container hosting platforms use ephemeral filesystems, so a local `feedback.db` file will reset on redeploy or fail under concurrent multi-instance writes.
- **Month format vs. calendar range:** `^\d{4}-\d{2}$` validates format (rejecting values like `abc` or `2026-13x`) but does not yet reject calendar-invalid months like `2026-13` or `2026-00`.
- **Exact-text deduplication:** `review_hash` normalizes only leading/trailing whitespace and case, so minor punctuation changes (e.g., `"Great!"` vs. `"Great."`) are stored as separate reviews.
- **LLM rate limits & nuance:** large inputs (up to 200 reviews = 10 sequential calls) can take time or hit free-tier rate limits (`HTTP 429` surfaced as `502`). Mixed reviews can occasionally lean moderately negative/positive depending on phrasing and model choice.
- **Mixed styling layers:** the app shell, UI primitives, and `UploadForm` use Tailwind CSS v4, while `PreviewTable` and `Dashboard` still use `App.css`.

## Future Improvements

- Add OCR fallback (e.g., Tesseract) for scanned PDFs.
- Migrate SQLite to PostgreSQL for persistent, multi-user cloud deployments.
- Tighten month validation to check calendar range (`01`–`12`).
- Finish migrating `PreviewTable` and `Dashboard` to the Tailwind UI components (`Card`, `Badge`, `Button`, `Spinner`) and remove `App.css`.
- Add automated `pytest` tests covering `db.py`, `llm.py` (mocked), and `main.py` (`TestClient`).
- Add CSV export and edit/delete actions for already-saved reviews.

## License

MIT — see [LICENSE](LICENSE).
