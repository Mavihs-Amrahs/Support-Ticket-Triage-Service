const API =
  import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1";

async function request(path, options = {}) {
  const response = await fetch(API + path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || "Request failed");
  }
  return response.json();
}

export const getTickets = (params = {}) =>
  request("/tickets?" + new URLSearchParams(params));
export const getOverview = () => request("/analytics/overview");
export const getCategories = () => request("/analytics/categories");
export const createTicket = (data) =>
  request("/tickets", { method: "POST", body: JSON.stringify(data) });
export const updateStatus = (id, status) =>
  request("/tickets/" + id + "/status", {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
