import { useEffect, useState, useCallback } from "react";
import { Outlet, Link, useLocation, useNavigate } from "react-router-dom";
import { Crosshair, LayoutDashboard, Eye, Briefcase, LogOut, Bell, Crown, Zap, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import AlertsPanel from "@/components/AlertsPanel";

const NAV = [
    { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, testid: "nav-dashboard" },
    { to: "/watchlist", label: "Watchlist", icon: Eye, testid: "nav-watchlist" },
    { to: "/portfolio", label: "Portfolio", icon: Briefcase, testid: "nav-portfolio" },
    { to: "/pricing", label: "Pricing", icon: Sparkles, testid: "nav-pricing" },
];

const PLAN_ICON = { lite: Crosshair, pro: Zap, elite: Crown };

export default function Layout() {
    const location = useLocation();
    const navigate = useNavigate();
    const [user, setUser] = useState(location.state?.user || null);
    const [alertsOpen, setAlertsOpen] = useState(true);

    useEffect(() => {
        if (user) return;
        (async () => {
            try {
                const res = await api.get("/auth/me");
                setUser(res.data);
            } catch { /* handled by ProtectedRoute */ }
        })();
    }, [user]);

    const handleLogout = useCallback(async () => {
        try { await api.post("/auth/logout"); } catch {}
        navigate("/", { replace: true });
    }, [navigate]);

    return (
        <div className="min-h-screen bg-[#0A0A0A] text-white flex flex-col">
            {/* Top Nav */}
            <header className="border-b border-white/10 h-14 flex items-center justify-between px-4 lg:px-6 sticky top-0 z-30 bg-[#0A0A0A]/95 backdrop-blur">
                <div className="flex items-center gap-8">
                    <Link to="/dashboard" className="flex items-center gap-2" data-testid="logo-link">
                        <Crosshair className="text-neon" size={20} strokeWidth={2.5} />
                        <span className="font-heading font-black tracking-tighter uppercase hidden sm:inline">
                            Card<span className="text-neon">Sniper</span>
                        </span>
                    </Link>
                    <nav className="flex items-center gap-1">
                        {NAV.map((n) => {
                            const active = location.pathname === n.to;
                            const Icon = n.icon;
                            return (
                                <Link
                                    key={n.to}
                                    to={n.to}
                                    data-testid={n.testid}
                                    className={`flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] px-3 py-2 border ${
                                        active
                                            ? "border-neon/50 text-neon bg-neon/5"
                                            : "border-transparent text-neutral-400 hover:text-white hover:border-white/10"
                                    } transition-colors`}
                                >
                                    <Icon size={14} />
                                    <span className="hidden md:inline">{n.label}</span>
                                </Link>
                            );
                        })}
                    </nav>
                </div>
                <div className="flex items-center gap-3">
                    <button
                        data-testid="toggle-alerts-btn"
                        onClick={() => setAlertsOpen((v) => !v)}
                        className={`lg:hidden p-2 border ${alertsOpen ? "border-neon/50 text-neon" : "border-white/10 text-neutral-400"}`}
                        title="Toggle alerts"
                    >
                        <Bell size={14} />
                    </button>
                    {user && (
                        <Link
                            to="/pricing"
                            data-testid="plan-chip"
                            className="hidden sm:flex items-center gap-1.5 border border-white/15 hover:border-neon/50 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-300 hover:text-neon transition-colors"
                            title="Manage plan"
                        >
                            {(() => { const PI = PLAN_ICON[user.plan] || Crosshair; return <PI size={12} className="text-neon" />; })()}
                            {user.plan_name || "Lite"}
                        </Link>
                    )}
                    {user && (
                        <div className="flex items-center gap-2" data-testid="user-chip">
                            {user.picture && (
                                <img src={user.picture} alt="" className="w-7 h-7 border border-white/10" />
                            )}
                            <span className="font-mono text-[11px] text-neutral-400 hidden md:inline">
                                {user.email}
                            </span>
                        </div>
                    )}
                    <button
                        data-testid="logout-btn"
                        onClick={handleLogout}
                        className="p-2 border border-white/10 text-neutral-400 hover:text-alert hover:border-alert/30 transition-colors"
                        title="Logout"
                    >
                        <LogOut size={14} />
                    </button>
                </div>
            </header>

            <div className="flex-1 grid lg:grid-cols-[1fr_360px]">
                <main className="min-h-[calc(100vh-56px)]">
                    <Outlet context={{ user, refreshUser: () => api.get("/auth/me").then((r) => setUser(r.data)) }} />
                </main>
                <aside className={`border-l border-white/10 bg-[#0A0A0A] ${alertsOpen ? "" : "hidden lg:block"}`}>
                    <AlertsPanel />
                </aside>
            </div>
        </div>
    );
}
