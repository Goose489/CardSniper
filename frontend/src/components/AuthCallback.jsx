import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/api";

export default function AuthCallback() {
    const navigate = useNavigate();
    const hasProcessed = useRef(false);

    useEffect(() => {
        // Idempotent guard against StrictMode double-run
        if (hasProcessed.current) return;
        hasProcessed.current = true;

        const hash = window.location.hash || "";
        const params = new URLSearchParams(hash.replace(/^#/, ""));
        const sessionId = params.get("session_id");

        if (!sessionId) {
            navigate("/", { replace: true });
            return;
        }

        (async () => {
            try {
                const res = await api.post("/auth/session", null, {
                    headers: { "X-Session-ID": sessionId },
                });
                // Clean the hash from URL and navigate
                window.history.replaceState(null, "", "/dashboard");
                navigate("/dashboard", { replace: true, state: { user: res.data } });
            } catch (e) {
                console.error("Auth exchange failed:", e);
                navigate("/", { replace: true });
            }
        })();
    }, [navigate]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-[#0A0A0A]" data-testid="auth-callback-loader">
            <div className="flex flex-col items-center gap-4">
                <div className="w-10 h-10 border-2 border-neon border-t-transparent rounded-full animate-spin" />
                <div className="font-mono text-xs tracking-[0.3em] text-neutral-400 uppercase">Authenticating</div>
            </div>
        </div>
    );
}
