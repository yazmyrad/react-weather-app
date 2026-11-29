import axios from "axios";

export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
// withCredentials: send the httpOnly refresh_token cookie to the API on its own origin.
export const api = axios.create({ baseURL: API_URL, withCredentials: true });

export function setAuthToken(token: string | null) {
  if (token) api.defaults.headers.common.Authorization = `Bearer ${token}`;
  else delete api.defaults.headers.common.Authorization;
}