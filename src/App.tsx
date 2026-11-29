import { lazy, Suspense } from "react";
import { createBrowserRouter, Outlet } from "react-router-dom";
import "./App.css";
import AuthCallback from "./pages/AuthCallback";
import Home from "./pages/Home";
import Login from "./pages/Login";
// The dashboard pulls in recharts (the bulk of the bundle); the landing page doesn't need it.
const Dashboard = lazy(() => import("./pages/Dashboard"));
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import { LocationProvider } from "./context/LocationContext";
 
export const router = createBrowserRouter([
  {
    element: <App />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/login", element: <Login /> },
      { path: "/auth/callback", element: <AuthCallback /> },
      { path: "/dashboard", element: <ProtectedRoute><Suspense fallback={<p className="muted">Loading…</p>}><Dashboard /></Suspense></ProtectedRoute> },
    ],
  },
]);
 
export default function App() {
  return (
    <AuthProvider>
      <LocationProvider>
        <Outlet />
      </LocationProvider>
    </AuthProvider>
  );
}
 