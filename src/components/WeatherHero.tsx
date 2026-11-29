import { parseServerDate } from "../utils/time";
import type { ReactNode } from "react";
import { useCurrentWeather } from "../hooks/useCurrentWeather";
import WeatherScene from "./WeatherScene";
import "./WeatherHero.css";

interface Props {
  /** "full" fills the viewport (landing page); "compact" is a card-sized banner (dashboard). */
  variant?: "full" | "compact";
  /** Rendered under the weather stats, e.g. a call-to-action button. */
  children?: ReactNode;
}

export default function WeatherHero({ variant = "full", children }: Props) {
  const { data, error, loading, reload } = useCurrentWeather();
  const when = data ? parseServerDate(data.fetchedAt) : null;
  const updated = when ? when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;

  return (
    <section className={`wh-hero wh-hero--${variant}`} aria-live="polite">
      {data ? (
        <WeatherScene
          className="wh-scene"
          style={{ borderRadius: variant === "full" ? 0 : 20 }}
          temp={data.temp}
          humidity={data.humidity}
          windSpeed={data.windspeed}
          description={data.conditions}
          dt={data.dt}
          sunrise={data.sunrise}
          sunset={data.sunset}
          isNight={data.sunrise && data.sunset ? undefined : data.isNight}
          lat={data.lat}
        />
      ) : (
        <div className="wh-skeleton" aria-hidden="true" />
      )}

      <div className="wh-overlay">
        <div className="wh-top">
          <span className="wh-place">{data?.place ?? ""}</span>
          {updated && <span className="wh-updated">Updated {updated}</span>}
        </div>

        <div className="wh-main">
          {loading && !data && <p className="wh-note">Checking the sky…</p>}
          {error && !data && (
            <>
              <p className="wh-note">{error}</p>
              <button type="button" className="wh-ghost" onClick={reload}>Try again</button>
            </>
          )}
          {data && (
            <>
              <div className="wh-temp">{Math.round(data.temp)}°</div>
              <div className="wh-cond">{data.conditions}</div>
            </>
          )}
        </div>

        <div className="wh-bottom">
          {data && (
            <div className="wh-stats">
              <span>💧 {Math.round(data.humidity)}%</span>
              <span>💨 {Number(data.windspeed).toFixed(1)} m/s</span>
            </div>
          )}
          {children}
        </div>
      </div>
    </section>
  );
} 