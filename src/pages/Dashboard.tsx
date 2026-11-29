import ForecastCard from "../components/ForecastCard";
import HistoryChart from "../components/HistoryChart";
import LogoutButton from "../components/LogoutButton";
import DeleteButton from "../components/DeleteButton";
import WeatherHero from "../components/WeatherHero";
import { useEnsureLocation } from "../hooks/useEnsureLocation";

export default function Dashboard() {
  // The forecast and history endpoints 404 until the user has a saved location.
  const { status, location, error, retry } = useEnsureLocation();

  return (
    <div className="dashboard">
      <header className="dash-header">
        <h1>Weather Dashboard</h1>
        <LogoutButton />
        <DeleteButton />
      </header>
      {/* mounted only once the location is saved, so /weather/current can use it */}
      {status === "ready" ? <WeatherHero variant="compact" /> : null}
      {status === "checking" && <p className="muted">Finding your location…</p>}
      {status === "failed" && (
        <section className="card">
          <p className="error">{error}</p>
          <button onClick={retry}>Try again</button>
        </section>
      )}
      {status === "ready" && (
        <>
          {location?.city && <p className="muted">Showing weather for {location.city}{location.country ? `, ${location.country}` : ""}</p>}
          <main className="dash-grid">
            <ForecastCard />
            <HistoryChart />
          </main>
        </>
      )}
    </div>
  );
}
