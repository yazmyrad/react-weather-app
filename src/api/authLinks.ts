const API_ORIGIN: string = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

/** Sends the browser to the backend, which redirects to Google and later back to /auth/callback#token=... */
export function loginWithGoogle() {
  window.location.href = `${API_ORIGIN}/api/v1/auth/google/login`;
}
