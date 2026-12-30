import { useState } from "react";
import { analyzePdf, analyzeText } from "../api";
import Button from "./ui/Button";
import Card from "./ui/Card";
import Spinner from "./ui/Spinner";

export default function UploadForm({ onAnalyzed }) {
  const [mode, setMode] = useState("text");
  const [text, setText] = useState("");
  const [file, setFile] = useState(null);
  const [month, setMonth] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  function handleModeChange(nextMode) {
    setMode(nextMode);
    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!/^\d{4}-\d{2}$/.test(month)) {
      setError("Please select a valid month.");
      return;
    }

    if (mode === "text" && !text.trim()) {
      setError("Please paste at least one review.");
      return;
    }

    if (mode === "pdf" && !file) {
      setError("Please choose a PDF file to upload.");
      return;
    }

    setLoading(true);
    try {
      const data =
        mode === "text"
          ? await analyzeText(text, month)
          : await analyzePdf(file, month);

      onAnalyzed({ month: data.month, rows: data.rows });
    } catch (err) {
      setError(err.message || "Analysis failed.");
    } finally {
      setLoading(false);
    }
  }

  function handleDragOver(event) {
    event.preventDefault();
    if (!loading) {
      setIsDragging(true);
    }
  }

  function handleDragLeave() {
    setIsDragging(false);
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    if (loading) return;

    const dropped = event.dataTransfer.files?.[0];
    if (dropped && dropped.name.toLowerCase().endsWith(".pdf")) {
      setFile(dropped);
    }
  }

  return (
    <Card
      title="Upload or Paste Reviews"
      description="Choose a month, then paste raw reviews or drop a PDF to analyze sentiment before saving."
    >
      <div
        className="mb-5 inline-flex w-full gap-1 rounded-lg bg-muted p-1 sm:w-auto"
        role="tablist"
        aria-label="Input mode"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "text"}
          className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none ${
            mode === "text"
              ? "bg-surface text-accent shadow-xs ring-1 ring-border"
              : "text-text-secondary hover:text-text"
          }`}
          onClick={() => handleModeChange("text")}
          disabled={loading}
        >
          Paste text
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "pdf"}
          className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none ${
            mode === "pdf"
              ? "bg-surface text-accent shadow-xs ring-1 ring-border"
              : "text-text-secondary hover:text-text"
          }`}
          onClick={() => handleModeChange("pdf")}
          disabled={loading}
        >
          Upload PDF
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-1.5">
          <label
            htmlFor="month-input"
            className="block text-sm font-medium text-text"
          >
            Month
          </label>
          <div className="relative max-w-xs">
            <svg
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-subtle"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            <input
              id="month-input"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              required
              disabled={loading}
              className="w-full rounded-lg border border-border-strong bg-surface py-2 pl-9 pr-3 text-sm text-text shadow-xs transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60"
            />
          </div>
          <p className="text-xs text-text-subtle">
            Reviews will be grouped under this month (YYYY-MM).
          </p>
        </div>

        {mode === "text" ? (
          <div className="space-y-1.5">
            <label
              htmlFor="reviews-textarea"
              className="block text-sm font-medium text-text"
            >
              Reviews
            </label>
            <textarea
              id="reviews-textarea"
              rows={7}
              placeholder="Paste reviews separated by blank lines (or one review per line)..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={loading}
              className="w-full resize-y rounded-lg border border-border-strong bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-text shadow-xs transition-colors placeholder:text-text-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60"
            />
          </div>
        ) : (
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-text">PDF file</span>
            <label
              htmlFor="pdf-input"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
                loading
                  ? "cursor-not-allowed border-border bg-muted opacity-60"
                  : isDragging
                    ? "cursor-pointer border-accent bg-accent-soft"
                    : "cursor-pointer border-border-strong bg-canvas hover:border-accent hover:bg-accent-soft/40"
              }`}
            >
              <input
                id="pdf-input"
                type="file"
                accept=".pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                disabled={loading}
                className="sr-only"
              />
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-accent-soft text-accent">
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
              </div>
              {file ? (
                <>
                  <p className="text-sm font-semibold text-text">{file.name}</p>
                  <p className="mt-1 text-xs text-text-subtle">
                    {(file.size / 1024).toFixed(1)} KB &middot; Click or drop another PDF to replace
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-medium text-text">
                    <span className="text-accent">Click to upload</span> or drag and drop
                  </p>
                  <p className="mt-1 text-xs text-text-subtle">PDF files only (.pdf)</p>
                </>
              )}
            </label>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-lg border border-negative-border bg-negative-bg px-4 py-3 text-sm text-negative-text"
          >
            <p className="font-medium">{error}</p>
            <button
              type="button"
              onClick={() => setError("")}
              aria-label="Dismiss error"
              className="shrink-0 rounded p-0.5 text-negative-text/80 transition-colors hover:bg-negative-border/40 hover:text-negative-text cursor-pointer"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        )}

        <div className="flex items-center justify-end pt-1">
          <Button type="submit" variant="primary" disabled={loading}>
            {loading && <Spinner size="sm" label="Analyzing" />}
            {loading ? "Analyzing..." : "Analyze"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
