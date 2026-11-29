import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { Weather } from "../types/weather";

export default function ForecastCard() {
  const [data, setData] = useState<Weather | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await api.get<Weather>("/weather/forecast");
        if (!cancelled) setData(res.data);
      } catch (e: any) {
        if (!cancelled) setError(e.response?.data?.detail ?? "Could not load forecast");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  return (
    <section className="card forecast-card">
      <h2>Tomorrow</h2>
      {loading && <p className="muted">Loading…</p>}
      {error && <p className="error">{error}</p>}
      {data && (
        <>
          <div className="forecast-temp">{data.temp.toFixed(1)}°C</div>
          <p className="conditions">{data.conditions}</p>
          <div className="stats">
            <span>💧 {data.humidity}%</span>
            <span>💨 {data.windspeed} m/s</span>
          </div>
        </>
      )}
    </section>
  );
}