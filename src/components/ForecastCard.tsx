import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { Weather } from "../types/weather";

type Kind = "clear" | "cloud" | "rain" | "storm" | "snow" | "fog";

function kindOf(text: string): Kind {
  const t = text.toLowerCase();
  if (/thunder|storm|гроз/.test(t)) return "storm";
  if (/snow|sleet|ice|blizzard|снег/.test(t)) return "snow";
  if (/rain|drizzle|shower|дожд|морос/.test(t)) return "rain";
  if (/fog|mist|haze|smoke|туман|дымк/.test(t)) return "fog";
  if (/cloud|overcast|облач|пасмурн/.test(t)) return "cloud";
  return "clear";
}
const ICON: Record<Kind, string> = { clear: "☀️", cloud: "☁️", rain: "🌧️", storm: "⛈️", snow: "❄️", fog: "🌫️" };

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

  const kind = data ? kindOf(data.conditions) : undefined;
  const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });

  return (
    <section className="card forecast-card" data-kind={kind}>
      <div className="fc-head">
        <h2>Tomorrow</h2>
        <span className="fc-date">{tomorrow}</span>
      </div>
      {loading && (<><div className="fc-skel big" /><div className="fc-skel" style={{ width: "40%" }} /><div className="fc-skel" /></>)}
      {error && <p className="error">{error}</p>}
      {data && kind && (
        <>
          <div className="fc-body">
            <div className="fc-main">
              <span className="fc-icon" aria-hidden="true">{ICON[kind]}</span>
              <div>
                <div className="fc-temp">{Math.round(data.temp)}°</div>
                <p className="fc-cond">{data.conditions}</p>
              </div>
            </div>
            <div className="fc-stats">
              <div className="fc-stat"><span>Humidity</span><b>💧 {Math.round(data.humidity)}%</b></div>
              <div className="fc-stat"><span>Wind</span><b>💨 {data.windspeed} m/s</b></div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}