import "./Dashboard.css";
import ForecastCard from "../components/ForecastCard";
import HistoryChart from "../components/HistoryChart";
import LogoutButton from "../components/LogoutButton";
import DeleteButton from "../components/DeleteButton";
import WeatherHero from "../components/WeatherHero";
import { useEnsureLocation } from "../hooks/useEnsureLocation";

export default function Dashboard() {
  // The forecast and history endpoints 404 until the user has a saved location.
  const { status, location, error, retry } = useEnsureLocation();
  const where = location ? [location.city, location.country].filter(Boolean).join(", ") : "";

  return (
    <div className="dash-shell">
      <aside className="dash-side">
        {where && <p className="dash-where"><span>Location</span>{where}</p>}
        <div className="dash-actions">
          <LogoutButton />
          <div className="dash-danger"><DeleteButton /></div>
        </div>
      </aside>

      <div className="dash-content">
        {/* mounted only once the location is saved, so /weather/current can use it */}
        {status === "ready" && <WeatherHero variant="compact" />}
        {status === "checking" && <section className="card dash-notice"><p className="muted">Finding your location…</p></section>}
        {status === "failed" && (
          <section className="card dash-notice">
            <p className="error">{error}</p>
            <button className="wh-ghost" onClick={retry}>Try again</button>
          </section>
        )}
        {status === "ready" && (
          <main className="dash-grid">
            <ForecastCard />
            <HistoryChart />
          </main>
        )}
      </div>
    </div>
  );
}