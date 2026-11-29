import { createBrowserRouter, Outlet } from "react-router-dom";
import "./App.css";
import AuthCallback from "./pages/AuthCallback";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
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
      { path: "/dashboard", element: <ProtectedRoute><Dashboard /></ProtectedRoute> },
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
