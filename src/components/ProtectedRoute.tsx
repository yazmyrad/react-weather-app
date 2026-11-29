import { useAuth } from "../context/AuthContext";
import { Spinner } from "./spinner/Spinner";
import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";

export default function ProtectedRoute({children} : {children: ReactNode}){
    const { accessToken, loading } = useAuth();
    console.log("[ProtectedRoute] accessToken:", !!accessToken, "loading:", loading);
    if (loading) return <Spinner />;  
    
    if (!accessToken) return <Navigate to="/login" replace />;

    return <>{children}</>;
}