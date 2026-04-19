import { useEffect, useRef, useState, useCallback } from "react";
import { api } from "@/lib/api";
import { Bell, ExternalLink, Flame } from "lucide-react";

export default function AlertsPanel() {
    const [alerts, setAlerts] = useState([]);
    const [loading, setLoading] = useState(false);
    const [lastUpdate, setLastUpdate] = useState(null);
    const [error, setError] = useState("");
    const timer = useRef(null);

    const fetchAlerts = useCallback(async () => {
        setLoading(true);
        try {
            const r = await api.get("/alerts");
            setAlerts(r.data.alerts || []);
            setLastUpdate(new Date());
            setError("");
        } catch (e) {
            setError("Feed error");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchAlerts();
        timer.current = setInterval(fetchAlerts, 45000);
        return () => clearInterval(timer.current);
    }, [fetchAlerts]);

    return (
        <div className="h-full flex flex-col" data-testid="alerts-panel">
            <div className="border-b border-white/10 px-5 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="relative">
                        <Bell size={16} className="text-neon" />
                        {alerts.length > 0 && (
                            <span className="absolute -top-1 -right-1 w-2 h-2 bg-neon rounded-full pulse-dot" />
                        )}
                    </div>
                    <span className="font-heading font-black uppercase tracking-tight text-sm">Sniper Alerts</span>
                </div>
                <button
                    data-testid="refresh-alerts-btn"
                    onClick={fetchAlerts}
                    className="font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-500 hover:text-neon"
                >
                    {loading ? "Scanning…" : "Refresh"}
                </button>
            </div>
            <div className="px-5 py-2 font-mono text-[10px] tracking-[0.2em] uppercase text-neutral-600 border-b border-white/5">
                {error ? (
                    <span className="text-alert">{error}</span>
                ) : (
                    <span>
                        {lastUpdate ? `Updated ${lastUpdate.toLocaleTimeString()}` : "Initializing feed"} · Auto 45s
                    </span>
                )}
            </div>

            <div className="flex-1 overflow-y-auto">
                {alerts.length === 0 && !loading && (
                    <div className="p-6 text-center">
                        <Flame size={28} className="text-neutral-700 mx-auto mb-3" />
                        <div className="font-mono text-[11px] tracking-[0.2em] uppercase text-neutral-500">
                            No hits yet
                        </div>
                        <div className="text-xs text-neutral-600 mt-2">
                            Add cards to your Watchlist with target prices to start receiving sniper alerts.
                        </div>
                    </div>
                )}

                <div className="divide-y divide-white/5">
                    {alerts.map((a) => (
                        <a
                            key={a.id}
                            data-testid={`alert-item-${a.id}`}
                            href={a.item_web_url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex gap-3 p-4 hover:bg-white/5 transition-colors group"
                        >
                            {a.image_url && (
                                <img src={a.image_url} alt="" className="w-14 h-14 object-cover border border-white/10 flex-shrink-0" />
                            )}
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap mb-1">
                                    {a.reasons.map((r) => (
                                        <span
                                            key={r}
                                            className={`font-mono text-[9px] tracking-[0.15em] uppercase font-bold px-1.5 py-0.5 ${
                                                r.includes("UNDERVALUED")
                                                    ? "bg-neon/10 text-neon border border-neon/30"
                                                    : r.includes("ENDING")
                                                    ? "bg-alert/10 text-alert border border-alert/30"
                                                    : "bg-white/5 text-neutral-300 border border-white/10"
                                            }`}
                                        >
                                            {r}
                                        </span>
                                    ))}
                                </div>
                                <div className="text-xs text-white line-clamp-2 font-medium">{a.title}</div>
                                <div className="flex items-center justify-between mt-2">
                                    <span className="font-mono font-bold text-neon text-sm">${a.price?.toFixed(2)}</span>
                                    <ExternalLink size={12} className="text-neutral-600 group-hover:text-neon" />
                                </div>
                            </div>
                        </a>
                    ))}
                </div>
            </div>
        </div>
    );
}
