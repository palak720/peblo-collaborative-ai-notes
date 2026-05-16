const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });

  if (response.status === 204) {
    return null;
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Request failed");
  }

  return data;
}

export const api = {
  getSession: () => request("/auth/session"),
  signup: (payload) => request("/auth/signup", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload) => request("/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  logout: () => request("/auth/logout", { method: "POST" }),
  getNotes: (params) => request(`/notes?${new URLSearchParams(params).toString()}`),
  createNote: (payload) => request("/notes", { method: "POST", body: JSON.stringify(payload) }),
  updateNote: (id, payload) => request(`/notes/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  generateSummary: (id, payload) => request(`/notes/${id}/generate-summary`, { method: "POST", body: JSON.stringify(payload || {}) }),
  getInsights: () => request("/insights"),
  getSharedNote: (shareId) => request(`/api/shared/${shareId}`)
};

export { API_URL };
