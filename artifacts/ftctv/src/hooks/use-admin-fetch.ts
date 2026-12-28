import { useState, useCallback } from "react";
import { apiFetch } from "@/lib/api-url";

export function useAdminFetch() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const fetchWithToken = useCallback(async <T>(url: string, options: RequestInit = {}): Promise<T> => {
    setIsLoading(true);
    setError(null);
    try {
      let token: string | null = null;
      try {
        token = localStorage.getItem("ftctv_admin_session");
      } catch {
        token = null;
      }
      const headers = new Headers(options.headers);
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
        headers.set("Content-Type", "application/json");
      }

      const res = await apiFetch(url, { ...options, headers });
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.message || res.statusText || "An error occurred");
      }
      return data;
    } catch (err: any) {
      setError(err);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return { fetchWithToken, isLoading, error };
}
