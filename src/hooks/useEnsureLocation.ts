import { useCallback, useEffect, useState } from "react";
import { ensureLocation, type SavedLocation } from "../api/location";
import { useAuth } from "../context/AuthContext";

export type LocationStatus = "checking" | "ready" | "failed";

export function useEnsureLocation() {
  const { accessToken } = useAuth();
  const [status, setStatus] = useState<LocationStatus>("checking");
  const [location, setLocation] = useState<SavedLocation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!accessToken) return;
    let cancelled = false;
    ensureLocation(accessToken).then(
      (loc) => { if (!cancelled) { setLocation(loc); setError(null); setStatus("ready"); } },
      (e: any) => {
        if (cancelled) return;
        setError(e.response?.data?.detail ?? "Could not determine your location");
        setStatus("failed");
      },
    );
    return () => { cancelled = true; };
  }, [accessToken, attempt]);

  const retry = useCallback(() => { setStatus("checking"); setAttempt((a) => a + 1); }, []);
  return { status, location, error, retry };
}
