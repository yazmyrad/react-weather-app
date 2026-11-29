import { useEffect, useState } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
} from "recharts";
import { api } from "../api/client";
import { parseServerDate } from "../utils/time";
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
        const points = res.data.map((w, i) => ({
          time: parseServerDate(w.fetched_at)?.toLocaleString(undefined, {
            month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
          }) ?? `#${i + 1}`,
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
        <ResponsiveContainer width="100%" height={340}>
          <LineChart data={data}>
            <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
            <XAxis dataKey="time" tick={{ fontSize: 11, fill: "#9aa3c0" }} stroke="rgba(255,255,255,0.15)" minTickGap={48} />
            <YAxis yAxisId="left" tick={{ fontSize: 11, fill: "#9aa3c0" }} stroke="rgba(255,255,255,0.15)" label={{ value: "°C", angle: -90, position: "insideLeft", fill: "#9aa3c0" }} />
            <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: "#9aa3c0" }} stroke="rgba(255,255,255,0.15)" label={{ value: "%", angle: 90, position: "insideRight", fill: "#9aa3c0" }} />
            <Tooltip contentStyle={{ background: "#0f1530", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 10, color: "#e8ecf6" }} labelStyle={{ color: "#9aa3c0" }} />
            <Line yAxisId="left" type="monotone" dataKey="temp" stroke="#ff7a6b" strokeWidth={2} name="Temp (°C)" dot={false} />
            <Line yAxisId="right" type="monotone" dataKey="humidity" stroke="#5aa9ff" strokeWidth={2} name="Humidity (%)" dot={false} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </section>
  );
}