import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getReviews } from "../api";

const REACTION_COLORS = {
  happy: "#16a34a",
  satisfied: "#22c55e",
  neutral: "#6b7280",
  disappointed: "#f59e0b",
  frustrated: "#f97316",
  angry: "#dc2626",
};

function computeReactionBreakdown(reviews) {
  const counts = {};
  for (const row of reviews) {
    counts[row.reaction] = (counts[row.reaction] || 0) + 1;
  }
  return Object.entries(counts).map(([name, value]) => ({ name, value }));
}

export default function Dashboard({
  summaries,
  loading,
  error,
  refreshKey,
  onRetry,
}) {
  const [selectedMonth, setSelectedMonth] = useState("");
  const [reviewsState, setReviewsState] = useState({
    requestKey: "",
    reviews: [],
    error: "",
  });

  // Derive the active month during render so we always fall back to the latest month.
  const activeMonth = summaries.some((item) => item.month === selectedMonth)
    ? selectedMonth
    : summaries[summaries.length - 1]?.month || "";

  const requestKey = activeMonth ? `${activeMonth}|${refreshKey}` : "";

  useEffect(() => {
    if (!activeMonth) {
      return;
    }

    // Ignore stale responses if the user switches months rapidly.
    let ignore = false;

    getReviews(activeMonth)
      .then((data) => {
        if (!ignore) {
          setReviewsState({ requestKey, reviews: data, error: "" });
        }
      })
      .catch((err) => {
        if (!ignore) {
          setReviewsState({
            requestKey,
            reviews: [],
            error: err.message || "Failed to load monthly reviews.",
          });
        }
      });

    return () => {
      ignore = true;
    };
  }, [activeMonth, requestKey]);

  if (loading && summaries.length === 0) {
    return (
      <section className="card">
        <p className="hint">Loading dashboard...</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="card">
        <p className="error-message" role="alert">
          {error}
        </p>
        <div className="form-actions" style={{ marginTop: "0.75rem" }}>
          <button type="button" className="btn btn-secondary" onClick={onRetry}>
            Retry
          </button>
        </div>
      </section>
    );
  }

  if (summaries.length === 0) {
    return (
      <section className="card">
        <p className="empty-state">No data yet. Upload reviews to see charts.</p>
      </section>
    );
  }

  const reviewsLoading = Boolean(requestKey) && reviewsState.requestKey !== requestKey;
  const reviewsError = reviewsLoading ? "" : reviewsState.error;
  const reviews = reviewsLoading ? [] : reviewsState.reviews;
  const reactionData = computeReactionBreakdown(reviews);

  return (
    <div className="dashboard">
      <div className="charts-grid">
        <section className="card">
          <h2>Sentiment Counts by Month</h2>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summaries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="month" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="positive_count" name="Positive" fill="#16a34a" />
                <Bar dataKey="neutral_count" name="Neutral" fill="#6b7280" />
                <Bar dataKey="negative_count" name="Negative" fill="#dc2626" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card">
          <h2>Avg Sentiment Score by Month</h2>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={summaries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="month" />
                <YAxis domain={[-1, 1]} />
                <ReferenceLine y={0} stroke="#9ca3af" strokeDasharray="4 4" />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="avg_sentiment_score"
                  name="Avg Score"
                  stroke="#2563eb"
                  strokeWidth={2}
                  dot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="card">
        <div className="month-controls">
          <h2>Monthly Breakdown</h2>
          <div className="month-picker">
            <label htmlFor="dashboard-month-select">Month</label>
            <select
              id="dashboard-month-select"
              className="cell-select"
              value={activeMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
            >
              {summaries.map((item) => (
                <option key={item.month} value={item.month}>
                  {item.month} ({item.total_reviews})
                </option>
              ))}
            </select>
          </div>
        </div>

        {reviewsLoading && <p className="hint">Loading reviews for {activeMonth}...</p>}

        {reviewsError && (
          <p className="error-message" role="alert">
            {reviewsError}
          </p>
        )}

        {!reviewsLoading && !reviewsError && reviews.length > 0 && (
          <div className="breakdown-content">
            <div className="pie-section">
              <h3>Reactions</h3>
              <div className="chart-box pie-box">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={reactionData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={85}
                      label
                    >
                      {reactionData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={REACTION_COLORS[entry.name] || "#2563eb"}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="table-wrapper">
              <table className="preview-table">
                <thead>
                  <tr>
                    <th>Review</th>
                    <th>Rating</th>
                    <th>Sentiment</th>
                    <th>Score</th>
                    <th>Reaction</th>
                  </tr>
                </thead>
                <tbody>
                  {reviews.map((row) => (
                    <tr key={row.id ?? row.review_hash}>
                      <td className="review-cell">{row.review}</td>
                      <td>{row.rating ?? "—"}</td>
                      <td>
                        <span className={`sentiment-badge sentiment-${row.sentiment}`}>
                          {row.sentiment}
                        </span>
                      </td>
                      <td>{row.sentiment_score}</td>
                      <td>{row.reaction}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
