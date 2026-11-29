import { useNavigate } from "react-router-dom";
import { loginWithGoogle } from "../api/authLinks";
import WeatherHero from "../components/WeatherHero";
import { useAuth } from "../context/AuthContext";

/** Public landing page: the weather outside right now. Sign in for the forecast and history. */
export default function Home() {
  const { accessToken, loading } = useAuth();
  const navigate = useNavigate();

  return (
    <WeatherHero variant="full">
      {!loading && (accessToken ? (
        <button type="button" className="wh-cta" onClick={() => navigate("/dashboard")}>
          Open dashboard
        </button>
      ) : (
        <>
          <button type="button" className="wh-cta" onClick={loginWithGoogle}>
            Sign in with Google
          </button>
          <p className="wh-hint">Sign in to see tomorrow&apos;s forecast and the last 7 days.</p>
        </>
      ))}
    </WeatherHero>
  );
}
