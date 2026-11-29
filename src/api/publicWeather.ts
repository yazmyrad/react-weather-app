/**
 * Current weather for visitors who are not logged in. Uses Open-Meteo (free, no API key, CORS enabled)
 * at the browser's location, falling back to an IP-based guess, and DEFAULT_PLACE only if that fails too.
 * If you add a public endpoint to your own backend later, replace fetchPublicWeather() only.
 */
export interface Place { name: string; lat: number; lon: number }

/** What the scene and overlay need. Optional fields improve the look when present. */
export interface CurrentView {
  temp: number;          // °C
  humidity: number;      // %
  windspeed: number;     // m/s
  conditions: string;    // free text, e.g. "light rain" (the scene parses it)
  fetchedAt: string;     // ISO time
  place?: string;
  lat?: number;          // lets the season follow the hemisphere
  dt?: number;           // unix seconds, with sunrise/sunset gives smooth dawn and dusk
  sunrise?: number;
  sunset?: number;
  isNight?: boolean;     // used when sunrise/sunset are missing
}

export const DEFAULT_PLACE: Place = { name: "Saint Petersburg", lat: 59.9343, lon: 30.3351 };

// WMO weather codes -> OpenWeather-style words, which WeatherScene understands.
const WMO: Record<number, string> = {
  0: "clear sky", 1: "few clouds", 2: "scattered clouds", 3: "overcast clouds",
  45: "fog", 48: "freezing fog",
  51: "light drizzle", 53: "drizzle", 55: "heavy drizzle", 56: "light freezing drizzle", 57: "heavy freezing drizzle",
  61: "light rain", 63: "moderate rain", 65: "heavy rain", 66: "light freezing rain", 67: "heavy freezing rain",
  71: "light snow", 73: "snow", 75: "heavy snow", 77: "light snow",
  80: "light shower rain", 81: "shower rain", 82: "heavy shower rain",
  85: "light snow showers", 86: "heavy snow showers",
  95: "thunderstorm", 96: "thunderstorm with hail", 99: "thunderstorm with heavy hail",
};

interface OpenMeteoResponse {
  current: { time: number; temperature_2m: number; relative_humidity_2m: number; weather_code: number; wind_speed_10m: number; is_day: number };
  daily?: { sunrise?: (number | null)[]; sunset?: (number | null)[] };
}

export function locate(timeoutMs = 8000): Promise<{ lat: number; lon: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 10 * 60_000 },
    );
  });
}

/**
 * Approximate location from the visitor's IP. BigDataCloud's client endpoint falls back to IP
 * geolocation when it is called without coordinates. City-level only, wrong on VPNs.
 */
async function locateByIp(signal?: AbortSignal): Promise<(Place & { approximate: true }) | null> {
  try {
    const res = await fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=en", { signal });
    if (!res.ok) return null;
    const j = (await res.json()) as { latitude?: number; longitude?: number; city?: string; locality?: string; countryName?: string };
    if (!Number.isFinite(j.latitude) || !Number.isFinite(j.longitude)) return null;
    return { name: j.city || j.locality || j.countryName || "Your area", lat: j.latitude!, lon: j.longitude!, approximate: true };
  } catch {
    return null;
  }
}

async function placeName(lat: number, lon: number, signal?: AbortSignal): Promise<string> {
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`;
    const res = await fetch(url, { signal });
    if (!res.ok) return "Your location";
    const j = (await res.json()) as { city?: string; locality?: string; principalSubdivision?: string };
    return j.city || j.locality || j.principalSubdivision || "Your location";
  } catch {
    return "Your location";
  }
}

export async function fetchPublicWeather(signal?: AbortSignal): Promise<CurrentView> {
  // 1) the browser's exact location  2) approximate location from the IP  3) DEFAULT_PLACE
  const gps = await locate();
  const ip = gps ? null : await locateByIp(signal);
  const { lat, lon } = gps ?? ip ?? DEFAULT_PLACE;
  const params = new URLSearchParams({
    latitude: String(lat), longitude: String(lon),
    current: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
    daily: "sunrise,sunset", wind_speed_unit: "ms", timeformat: "unixtime", timezone: "auto", forecast_days: "1",
  });
  const [res, place] = await Promise.all([
    fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal }),
    gps ? placeName(lat, lon, signal) : Promise.resolve((ip ?? DEFAULT_PLACE).name),
  ]);
  if (!res.ok) throw new Error(`Weather service answered ${res.status}`);
  const j = (await res.json()) as OpenMeteoResponse;
  const c = j.current;
  const sunrise = j.daily?.sunrise?.[0];
  const sunset = j.daily?.sunset?.[0];
  return {
    temp: c.temperature_2m,
    humidity: c.relative_humidity_2m,
    windspeed: c.wind_speed_10m,
    conditions: WMO[c.weather_code] ?? "clear sky",
    fetchedAt: new Date().toISOString(),
    place, lat,
    dt: c.time,
    sunrise: typeof sunrise === "number" ? sunrise : undefined,
    sunset: typeof sunset === "number" ? sunset : undefined,
    isNight: c.is_day === 0,
  };
}