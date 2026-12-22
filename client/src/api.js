import axios from "axios";

export const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000";

const api = axios.create({
  baseURL: API_BASE,
});

export const getAuthToken = () =>
  localStorage.getItem("token") || sessionStorage.getItem("token");

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const clearAuth = () => {
  ["token", "authUser"].forEach((key) => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  });
};

// True when a request failed only because the server is asleep / unreachable (Render free plan wakes in ~30-60 s)
export const isTransientError = (error) => {
  if (!error?.response) return true; // network error, timeout, or the sleeping server's reply had no CORS headers
  return [408, 429, 502, 503, 504].includes(error.response.status);
};

// A logged-in request that comes back 401 means the session is no longer valid: go to login with a message
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const sentToken = Boolean(error.config?.headers?.Authorization);
    const url = String(error.config?.url || "");
    if (error.response?.status === 401 && sentToken && !url.startsWith("/login")) {
      clearAuth();
      if (!window.location.pathname.startsWith("/login")) window.location.replace("/login?expired=1");
    }
    return Promise.reject(error);
  },
);

export default api;
