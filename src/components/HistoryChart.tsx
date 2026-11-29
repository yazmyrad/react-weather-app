import { useEffect, useState } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from "recharts";
import { api } from "../api/client";
import type { Weather } from "../types/weather";

type Point = { time: string; temp: number; humidity: number };

export default function HistoryChart() {
  const [data, setData] = useState<Point[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await api.get<Weather[]>("/weather/history", { params: { days: 7 } });
        const points = res.data.map((w) => ({
          time: new Date(w.fetched_at).toLocaleString(undefined, {
            month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
          }),
          temp: w.temp,
          humidity: w.humidity,
        }));
        if (!cancelled) setData(points);
      } catch (e: any) {
        if (e.response?.status === 404) {
          if (!cancelled) setData([]);
        } else if (!cancelled) {
          setError(e.response?.data?.detail ?? "Could not load history");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  return (
    <section className="card chart-card">
      <h2>Last 7 Days</h2>
      {loading && <p className="muted">Loading…</p>}
      {error && <p className="error">{error}</p>}
      {!loading && !error && data.length === 0 && (
        <p className="muted">No data yet — the scheduler writes every 30 minutes.</p>
      )}
      {data.length > 0 && (
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="time" tick={{ fontSize: 11 }} />
            <YAxis yAxisId="left" label={{ value: "°C", angle: -90, position: "insideLeft" }} />
            <YAxis yAxisId="right" orientation="right" label={{ value: "%", angle: 90, position: "insideRight" }} />
            <Tooltip />
            <Line yAxisId="left" type="monotone" dataKey="temp" stroke="#ef4444" name="Temp (°C)" dot={false} />
            <Line yAxisId="right" type="monotone" dataKey="humidity" stroke="#3b82f6" name="Humidity (%)" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </section>
  );
}