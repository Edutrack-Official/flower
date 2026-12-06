import { useCallback, useEffect, useRef, useState } from "react";
import { api, apiError } from "@/api/client";

/**
 * GET a resource and keep it fresh.
 *
 * `reload()` refetches without blanking what is on screen, so recording a
 * payment does not flash the whole page back to a spinner.
 */
export function useApi<T>(url: string | null, params?: Record<string, string | undefined>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!url);
  const key = url ? `${url}?${JSON.stringify(params ?? {})}` : null;
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!url) return;
    const ticket = ++latest.current;
    setLoading(true);
    try {
      const clean = Object.fromEntries(Object.entries(params ?? {}).filter(([, v]) => v !== undefined && v !== ""));
      const res = await api.get<T>(url, { params: clean });
      // A slower earlier request must not overwrite a newer one (fast tab switching).
      if (ticket === latest.current) {
        setData(res.data);
        setError(null);
      }
    } catch (err) {
      if (ticket === latest.current) setError(apiError(err, "Could not load this page"));
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, error, loading, reload: load, setData };
}
