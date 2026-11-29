import { useEffect, useRef, useState } from "react";
import "./Dashboard.css";
import ForecastCard from "../components/ForecastCard";
import HistoryChart from "../components/HistoryChart";
import LogoutButton from "../components/LogoutButton";
import DeleteButton from "../components/DeleteButton";
import WeatherHero from "../components/WeatherHero";
import { useEnsureLocation } from "../hooks/useEnsureLocation";

/** Corner menu: logout and delete live here so they don't take page space. */
function AccountMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div className="dash-menu" ref={ref}>
      <button className="dash-menu-btn" aria-label="Account menu" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5.5h14M3 10h14M3 14.5h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
      </button>
      {open && (
        <div className="dash-menu-pop" role="menu">
          <LogoutButton />
          <div className="dash-danger"><DeleteButton /></div>
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  // The forecast and history endpoints 404 until the user has a saved location.
  const { status, location, error, retry } = useEnsureLocation();
  const where = location ? [location.city, location.country].filter(Boolean).join(", ") : "";

  return (
    <div className="dash-shell">
      <header className="dash-bar">
        <h1 className="dash-brand">Weather{where && <small>{where}</small>}</h1>
        <AccountMenu />
      </header>

      {/* hero mounts only once the location is saved, so /weather/current can use it */}
      {status === "ready" && <WeatherHero variant="compact" />}
      {status === "checking" && <section className="card dash-notice"><p className="muted">Finding your location…</p></section>}
      {status === "failed" && (
        <section className="card dash-notice">
          <p className="error">{error}</p>
          <button className="wh-ghost" onClick={retry}>Try again</button>
        </section>
      )}
      {status === "ready" && (
        <main className="dash-stack">
          <ForecastCard />
          <HistoryChart />
        </main>
      )}
    </div>
  );
}