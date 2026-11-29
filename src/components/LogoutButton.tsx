import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function LogoutButton() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    try {
      await api.post("/api/v1/auth/google/logout");
    } catch {
      // ignore — clear local state regardless
    }
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <button className="logout-btn" onClick={handleLogout}>
      Logout
    </button>
  );
}