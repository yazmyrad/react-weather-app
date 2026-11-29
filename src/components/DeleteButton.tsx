import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../api/client";


export default function DeleteButton() {
    const { logout } = useAuth();
    const navigate = useNavigate();

    async function deleteAccount() {
        if (!confirm("Delete your account? This cannot be undone.")) return;
        try {
            await api.delete("/api/v1/auth/google/me");  
            logout();                                    
            navigate("/login", { replace: true });
        } catch (e: any) {
            alert(e.response?.data?.detail ?? "Could not delete account");
        }
    }

    return (
        <button className="logout-btn" onClick={deleteAccount}>
            Delete account
        </button>
    );
}