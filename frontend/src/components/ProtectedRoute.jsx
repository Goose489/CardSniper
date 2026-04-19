import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api } from "@/lib/api";

export default function ProtectedRoute({ children }) {
    const location = useLocation();
    const initial = location.state?.user ? true : null;
    const [status, setStatus] = useState(initial); // null=loading, true=auth, false=unauth

    useEffect(() => {
        if (location.state?.user) return;
        // Skip /auth/me check if we're processing OAuth callback
        if (window.location.hash?.includes("session_id=")) {
            return;
        }
        (async () => {
            try {
                await api.get("/auth/me");
                setStatus(true);
            } catch {
                setStatus(false);
            }
        })();
    }, [location.state]);

    if (status === null) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[#0A0A0A]">
                <div className="w-8 h-8 border-2 border-neon border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }
    if (status === false) {
        return <Navigate to="/" replace />;
    }
    return children;
}
