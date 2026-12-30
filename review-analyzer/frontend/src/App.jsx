import { useEffect, useState } from "react";
import { getSummary } from "./api";
import "./App.css";
import Dashboard from "./components/Dashboard";
import PreviewTable from "./components/PreviewTable";
import UploadForm from "./components/UploadForm";

export default function App() {
  const [activeTab, setActiveTab] = useState("upload");
  const [previewMonth, setPreviewMonth] = useState("");
  const [previewRows, setPreviewRows] = useState(null);
  const [statusMessage, setStatusMessage] = useState("");

  const [summaries, setSummaries] = useState([]);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let ignore = false;

    getSummary()
      .then((data) => {
        if (!ignore) {
          setSummaries(data);
          setSummaryError("");
        }
      })
      .catch((err) => {
        if (!ignore) {
          setSummaryError(err.message || "Failed to load summaries.");
        }
      })
      .finally(() => {
        if (!ignore) {
          setSummaryLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [refreshKey]);

  function handleRetrySummary() {
    setSummaryLoading(true);
    setSummaryError("");
    setRefreshKey((k) => k + 1);
  }

  function handleAnalyzed({ month, rows }) {
    setStatusMessage("");
    setPreviewMonth(month);
    setPreviewRows(rows);
  }

  function handleSaved({ saved, skipped }) {
    setStatusMessage(`Saved ${saved}, skipped ${skipped} duplicates`);
    setPreviewRows(null);
    setPreviewMonth("");
    setSummaryLoading(true);
    setSummaryError("");
    setRefreshKey((k) => k + 1);
  }

  function handleDiscard() {
    setPreviewRows(null);
    setPreviewMonth("");
    setStatusMessage("");
  }

  return (
    <div className="min-h-screen bg-muted text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-white">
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
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <div>
              <h1 className="text-lg font-semibold leading-tight text-text sm:text-xl">
                Review Sentiment Analyzer
              </h1>
              <p className="text-xs text-text-subtle sm:text-sm">
                Analyze customer reviews and track monthly sentiment trends.
              </p>
            </div>
          </div>

          <nav
            className="flex w-full gap-1 rounded-lg bg-muted p-1 sm:w-auto"
            aria-label="Main views"
          >
            <button
              type="button"
              aria-current={activeTab === "upload" ? "page" : undefined}
              className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors cursor-pointer sm:flex-none ${
                activeTab === "upload"
                  ? "bg-surface text-accent shadow-xs ring-1 ring-border"
                  : "text-text-secondary hover:text-text"
              }`}
              onClick={() => setActiveTab("upload")}
            >
              Upload
            </button>
            <button
              type="button"
              aria-current={activeTab === "dashboard" ? "page" : undefined}
              className={`flex-1 rounded-md px-4 py-2 text-sm font-medium transition-colors cursor-pointer sm:flex-none ${
                activeTab === "dashboard"
                  ? "bg-surface text-accent shadow-xs ring-1 ring-border"
                  : "text-text-secondary hover:text-text"
              }`}
              onClick={() => setActiveTab("dashboard")}
            >
              Dashboard
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {statusMessage && (
          <div
            className="mb-6 rounded-lg border border-positive-border bg-positive-bg px-4 py-3 text-sm font-medium text-positive-text"
            role="status"
          >
            {statusMessage}
          </div>
        )}

        {activeTab === "upload" ? (
          <div className="space-y-6">
            <UploadForm onAnalyzed={handleAnalyzed} />
            {previewRows !== null && (
              <PreviewTable
                month={previewMonth}
                rows={previewRows}
                onRowsChange={setPreviewRows}
                onSaved={handleSaved}
                onDiscard={handleDiscard}
              />
            )}
          </div>
        ) : (
          <Dashboard
            summaries={summaries}
            loading={summaryLoading}
            error={summaryError}
            refreshKey={refreshKey}
            onRetry={handleRetrySummary}
          />
        )}
      </main>
    </div>
  );
}
