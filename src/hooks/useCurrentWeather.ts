import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { ensureLocation } from "../api/location";
import { fetchPublicWeather, type CurrentView } from "../api/publicWeather";
import { useAuth } from "../context/AuthContext";
import type { Weather } from "../types/weather";

const REFRESH_MS = 10 * 60_000;

function fromBackend(w: Weather): CurrentView {
  return { temp: w.temp, humidity: w.humidity, windspeed: w.windspeed, conditions: w.conditions, fetchedAt: w.fetched_at };
}

/**
 * Logged in  -> the backend's /weather/current (the user's saved location).
 * Logged out -> public weather at the visitor's location.
 * If the backend call fails (no location saved yet, expired token...) it falls back to public weather.
 */
export function useCurrentWeather() {
  const { accessToken, loading: authLoading } = useAuth();
  const [data, setData] = useState<CurrentView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    const ctrl = new AbortController();
    (async () => {
      try {
        let view: CurrentView | null = null;
        if (accessToken) {
          try {
            // /weather/current 404s until the user has a saved location
            await ensureLocation(accessToken).catch(() => {});
            const res = await api.get<Weather>("/weather/current", { signal: ctrl.signal });
            view = fromBackend(res.data);
          } catch {
            if (ctrl.signal.aborted) return;
          }
        }
        view ??= await fetchPublicWeather(ctrl.signal);
        if (ctrl.signal.aborted) return;
        setData(view);
        setError(null);
      } catch (e) {
        if (ctrl.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Could not load the weather");
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    })();
    return () => ctrl.abort();
  }, [accessToken, authLoading, tick]);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), REFRESH_MS);
    return () => window.clearInterval(id);
  }, []);

  const reload = useCallback(() => { setLoading(true); setTick((t) => t + 1); }, []);
  return { data, error, loading: loading || authLoading, reload };
}
