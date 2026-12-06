import axios, { type AxiosError } from "axios";

export const API_BASE: string = import.meta.env.VITE_API_BASE ?? "http://localhost:7095/api";

export const STORAGE_KEYS = {
  token: "fa:token",
  refreshToken: "fa:refreshToken",
  user: "fa:user",
} as const;

/** Broadcast when the session ends, so AuthContext can react without a hard reload. */
export const SESSION_EXPIRED_EVENT = "fa:session-expired";

const emitSessionExpired = () => {
  // The stored token is the latch, as in PAT360: four failing calls raise one event.
  if (!localStorage.getItem(STORAGE_KEYS.token)) return;
  localStorage.removeItem(STORAGE_KEYS.token);
  localStorage.removeItem(STORAGE_KEYS.refreshToken);
  localStorage.removeItem(STORAGE_KEYS.user);
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
};

let refreshInFlight: Promise<string | null> | null = null;

/** One refresh at a time; every 401 that lands meanwhile waits on the same call. */
function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  const refreshToken = localStorage.getItem(STORAGE_KEYS.refreshToken);
  if (!refreshToken) return Promise.resolve(null);

  refreshInFlight = axios
    .post(`${API_BASE}/auth/refresh`, { refreshToken }, { timeout: 20_000 })
    .then((res) => {
      const next = (res.data as { accessToken?: string })?.accessToken ?? null;
      if (next) localStorage.setItem(STORAGE_KEYS.token, next);
      return next;
    })
    .catch(() => null)
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

export const api = axios.create({ baseURL: API_BASE, timeout: 60_000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(STORAGE_KEYS.token);
  if (token) config.headers.set("Authorization", `Bearer ${token}`);
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const request = error.config as (typeof error.config & { _retried?: boolean }) | undefined;
    const isAuthCall = request?.url?.startsWith("/auth/") && !request.url.startsWith("/auth/me");

    if (error.response?.status === 401 && request && !request._retried && !isAuthCall) {
      request._retried = true;
      const next = await refreshAccessToken();
      if (next) {
        request.headers.set("Authorization", `Bearer ${next}`);
        return api.request(request);
      }
      emitSessionExpired();
    }
    return Promise.reject(error);
  },
);

/** The server's `{ error }` message, or a fallback that says what failed. */
export function apiError(err: unknown, fallback = "Something went wrong"): string {
  const e = err as AxiosError<{ error?: string }>;
  if (e?.response?.data?.error) return e.response.data.error;
  if (e?.code === "ERR_NETWORK") return "Cannot reach the server. Check your connection.";
  if (err instanceof Error && !e?.isAxiosError) return err.message;
  return fallback;
}

export function apiDetails<T = Record<string, unknown>>(err: unknown): T | undefined {
  return (err as AxiosError<{ details?: T }>)?.response?.data?.details;
}
