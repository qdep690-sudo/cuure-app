// Single shared HTTP client for the admin portal. Talks directly to the same
// FastAPI backend and database used by the Cuure mobile/web app — no separate
// admin database or mock data source.

const DEFAULT_BASE_URL = "https://api.cuurehealth.co.in/api";

export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, "") || DEFAULT_BASE_URL;

const TOKEN_KEY = "cuure_admin_token";

export function getAdminToken(): string | null {
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setAdminToken(token: string): void {
  window.localStorage.setItem(TOKEN_KEY, token);
}

export function clearAdminToken(): void {
  window.localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function readErrorDetail(res: Response): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body?.detail === "string") return body.detail;
    if (Array.isArray(body?.detail)) return body.detail.map((d: { msg?: string }) => d.msg).join(", ");
  } catch {
    // response body wasn't JSON — fall through to status text
  }
  return res.statusText || `Request failed (${res.status})`;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  const token = getAdminToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  } catch {
    throw new ApiError("Could not reach the Cuure backend. Check your connection and try again.", 0);
  }

  if (!res.ok) {
    if (res.status === 401) clearAdminToken();
    throw new ApiError(await readErrorDetail(res), res.status);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
