import { useState } from "react";
import { saveReviews } from "../api";

const SENTIMENT_OPTIONS = ["positive", "neutral", "negative"];
const REACTION_OPTIONS = [
  "happy",
  "satisfied",
  "neutral",
  "disappointed",
  "frustrated",
  "angry",
];

export default function PreviewTable({
  month,
  rows,
  onRowsChange,
  onSaved,
  onDiscard,
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function updateRow(index, field, value) {
    const nextRows = rows.map((row, i) =>
      i === index ? { ...row, [field]: value } : row
    );
    onRowsChange(nextRows);
  }

  function handleRatingChange(index, rawValue) {
    // Store empty input as null so missing ratings are never coerced to 0.
    if (rawValue === "") {
      updateRow(index, "rating", null);
      return;
    }
    const parsed = Number(rawValue);
    updateRow(index, "rating", Number.isNaN(parsed) ? null : parsed);
  }

  function handleDelete(index) {
    onRowsChange(rows.filter((_, i) => i !== index));
  }

  async function handleSave() {
    setError("");

    const invalidRatingIndex = rows.findIndex(
      (row) => row.rating !== null && (row.rating < 1 || row.rating > 5)
    );
    if (invalidRatingIndex !== -1) {
      setError(`Row ${invalidRatingIndex + 1} rating must be between 1 and 5 or empty.`);
      return;
    }

    setSaving(true);
    try {
      const result = await saveReviews(month, rows);
      onSaved({
        saved: result.saved,
        skipped: result.skipped_duplicates,
      });
    } catch (err) {
      setError(err.message || "Failed to save reviews.");
    } finally {
      setSaving(false);
    }
  }

  const count = rows.length;

  return (
    <section className="card">
      <div className="preview-header">
        <div>
          <h2>Preview Results ({month})</h2>
          <p className="hint">
            Edit ratings, sentiment, or reactions before saving to SQLite.
          </p>
        </div>
        <div className="preview-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onDiscard}
            disabled={saving}
          >
            Discard
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSave}
            disabled={saving || count === 0}
          >
            {saving ? "Saving..." : `Save ${count} ${count === 1 ? "review" : "reviews"}`}
          </button>
        </div>
      </div>

      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}

      {count === 0 ? (
        <p className="empty-state">All preview rows were removed. Click Discard to reset.</p>
      ) : (
        <div className="table-wrapper">
          <table className="preview-table">
            <thead>
              <tr>
                <th>Review</th>
                <th>Rating</th>
                <th>Sentiment</th>
                <th>Reaction</th>
                <th aria-label="Actions"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  <td className="review-cell">{row.review}</td>
                  <td>
                    <input
                      type="number"
                      className="cell-input rating-input"
                      min="1"
                      max="5"
                      step="0.5"
                      placeholder="—"
                      aria-label={`Rating for row ${index + 1}`}
                      value={row.rating ?? ""}
                      onChange={(e) => handleRatingChange(index, e.target.value)}
                      disabled={saving}
                    />
                  </td>
                  <td className={`sentiment-cell sentiment-${row.sentiment}`}>
                    <select
                      className="cell-select"
                      aria-label={`Sentiment for row ${index + 1}`}
                      value={row.sentiment}
                      onChange={(e) => updateRow(index, "sentiment", e.target.value)}
                      disabled={saving}
                    >
                      {SENTIMENT_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select
                      className="cell-select"
                      aria-label={`Reaction for row ${index + 1}`}
                      value={row.reaction}
                      onChange={(e) => updateRow(index, "reaction", e.target.value)}
                      disabled={saving}
                    >
                      {REACTION_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => handleDelete(index)}
                      disabled={saving}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
