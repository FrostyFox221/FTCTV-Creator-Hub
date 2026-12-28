const configuredApiOrigin = (import.meta.env.VITE_API_URL ?? "").trim().replace(/\/+$/, "");

/** Optional API origin, e.g. https://api.ftctv.press (without the /api suffix). */
export const API_BASE_URL = configuredApiOrigin;

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(apiUrl(path), init);
}
