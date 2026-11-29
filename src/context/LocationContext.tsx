import { createContext, useContext, useEffect, useState, useCallback } from "react";
import type { ReactNode } from "react";
import { api } from "../api/client";
type Status = "checking" | "missing" | "resolving" | "ready" | "error";

type Ctx = {
  status: Status;
  version: number;        
  resolve: () => Promise<void>;
};

const LocationContext = createContext<Ctx | undefined>(undefined);

export function LocationProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("checking");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api.get("/geo/location/fetch")
      .then(() => !cancelled && setStatus("ready"))
      .catch(() => !cancelled && setStatus("missing"));
    return () => { cancelled = true; };
  }, []);

  const resolve = useCallback(async () => {
    setStatus("resolving");

    try {
        await api.post("/geo/location/auto");
        setStatus("ready");
        setVersion(v => v + 1);
        return;
    } catch {}
    

    setStatus("error");
  }, []);

  return (
    <LocationContext.Provider value={{ status, version, resolve }}>
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error("useLocation must be inside LocationProvider");
  return ctx;
}