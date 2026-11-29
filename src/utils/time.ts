/**
 * Parses a timestamp from the backend without ever producing "Invalid Date".
 *  - "2026-11-29 20:00:00" or "2026-11-29T20:00:00.123456" with no timezone is treated as UTC
 *    (Python's naive datetimes), instead of the browser's local time.
 *  - unix seconds or milliseconds are accepted.
 * Returns null when the value is missing or unreadable so the caller can hide it.
 */
export function parseServerDate(v: unknown): Date | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") {
    const d = new Date(v < 1e12 ? v * 1000 : v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof v !== "string") return null;
  let s = v.trim().replace(" ", "T");
  if (/^\d{4}-\d{2}-\d{2}T/.test(s) && !/(z|[+-]\d{2}(:?\d{2})?)$/i.test(s.slice(10))) s += "Z";
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}