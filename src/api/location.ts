import { api } from "./client";

export interface SavedLocation { city: string | null; country: string | null; latitude: number; longitude: number }

const inflight = new Map<string, Promise<SavedLocation>>();

/**
 * Makes sure the signed-in user has a saved location on the backend.
 *   GET  /geo/location/fetch  -> 200 saved, 404 "No location set"
 *   POST /geo/location/auto   -> the server geolocates the request IP and saves it
 * /weather/forecast, /weather/current and the scheduler that fills /weather/history
 * all depend on that saved row. Memoised per token so React StrictMode and several
 * components don't fire it repeatedly. A failure is not cached, so a retry works.
 */
export function ensureLocation(token: string): Promise<SavedLocation> {
  let p = inflight.get(token);
  if (!p) {
    p = (async () => {
      try {
        return (await api.get<SavedLocation>("/geo/location/fetch")).data;
      } catch (e: any) {
        if (e.response?.status !== 404) throw e;
      }
      return (await api.post<SavedLocation>("/geo/location/auto")).data;
    })();
    p.catch(() => inflight.delete(token));
    inflight.set(token, p);
  }
  return p;
}
