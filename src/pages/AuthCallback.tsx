import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function AuthCallback() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;   // ← StrictMode guard
    processed.current = true;

    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = params.get("token");

    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    login(token);
    navigate("/dashboard", { replace: true });
  }, [navigate, login]);

  return <p>Logging you in…</p>;
}