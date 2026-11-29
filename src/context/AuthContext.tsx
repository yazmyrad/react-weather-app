import { useState, useEffect, useContext, createContext, useCallback } from 'react';
import type { ReactNode } from 'react';
import { api, setAuthToken } from '../api/client';


type AuthContextType = {
    accessToken: string | null;
    login: (token: string) => void;
    logout: () => void;
    loading: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({children} : {children: ReactNode}){

    const [accessToken, setaccessToken] = useState<string | null>(null);
    const [loading, setLoading] = useState<boolean>(true);

    const login = useCallback((token: string) => {
        console.log("[Auth] login() called");
        setAuthToken(token);
        setaccessToken(token);
    }, []);

    const logout = useCallback(() => {
        console.log("[Auth] logout() called");
        setAuthToken(null);
        setaccessToken(null);
    }, []);
    
    useEffect(() => {
        let cancelled = false;
        async function tryRefresh() {
            // Coming back from Google with a fresh token: AuthCallback logs in, a refresh here would only race it.
            if (window.location.hash.includes("token=")) {
                setLoading(false);
                return;
            }
            console.log("[Auth] tryRefresh started");
            try {
                const res = await api.post("/api/v1/auth/google/refresh");
                console.log("[Auth] refresh SUCCESS, token set");
                if (!cancelled) login(res.data.access_token);
            } catch (e){
                console.log("[Auth] refresh FAILED, clearing token");
                if (!cancelled) logout();
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        tryRefresh();
        return () => { cancelled = true; };
    }, [login, logout]);

    return (
        <AuthContext.Provider value={{ accessToken, login, logout, loading }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
    return ctx;
};