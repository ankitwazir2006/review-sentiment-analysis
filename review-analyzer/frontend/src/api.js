// Strip trailing slash so joining with "/api/..." never produces double slashes.
const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/+$/, "");

async function handleResponse(response) {
  let data = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON error bodies (e.g., proxy 502 HTML) still need a readable fallback error.
  }

  if (!response.ok) {
    const message = data?.detail || response.statusText || `Request failed (${response.status})`;
    throw new Error(message);
  }

  return data;
}

export async function analyzeText(text, month) {
  const response = await fetch(`${API_URL}/api/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, month }),
  });
  return handleResponse(response);
}

export async function analyzePdf(file, month) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("month", month);

  // Leave Content-Type unset so the browser adds the required multipart boundary.
  const response = await fetch(`${API_URL}/api/analyze-pdf`, {
    method: "POST",
    body: formData,
  });
  return handleResponse(response);
}

export async function saveReviews(month, rows) {
  const response = await fetch(`${API_URL}/api/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ month, rows }),
  });
  return handleResponse(response);
}

export async function getSummary() {
  const response = await fetch(`${API_URL}/api/summary`);
  return handleResponse(response);
}

export async function getReviews(month) {
  const params = new URLSearchParams({ month });
  const response = await fetch(`${API_URL}/api/reviews?${params.toString()}`);
  return handleResponse(response);
}
