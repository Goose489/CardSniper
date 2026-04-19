import { useEffect, useRef, useState, useCallback } from "react";
import { api } from "@/lib/api";
import { Link } from "react-router-dom";
import { Flame, ExternalLink, Lock, RefreshCw } from "lucide-react";

export default function HotDealsBar({ plan = "lite" }) {
    const [deals, setDeals] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [generatedAt, setGeneratedAt] = useState(null);
    const timer = useRef(null);
    const isUnlocked = plan === "pro" || plan === "elite";

    const fetchDeals = useCallback(async () => {
        if (!isUnlocked) return;
        setLoading(true);
        try {
            const r = await api.get("/hot-deals");
            setDeals(r.data.deals || []);
            setGeneratedAt(r.data.generated_at);
            setError("");
        } catch (e) {
            setError(e?.response?.data?.detail?.error || "Failed to load deals");
        } finally {
            setLoading(false);
        }
    }, [isUnlocked]);

    useEffect(() => {
        if (!isUnlocked) return;
        fetchDeals();
        timer.current = setInterval(fetchDeals, 90000);
        return () => timer.current && clearInterval(timer.current);
    }, [fetchDeals, isUnlocked]);

    if (!isUnlocked) {
        return (
            <div
                data-testid="hot-deals-bar-locked"
                className="relative mb-5 border border-white/10 bg-[#141414] overflow-hidden"
            >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-neon/5 to-transparent pointer-events-none" />
                <div className="relative flex items-center justify-between gap-4 px-5 py-4 flex-wrap">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 border border-neon/40 flex items-center justify-center">
                            <Lock size={14} className="text-neon" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2 mb-0.5">
                                <Flame size={14} className="text-neon" />
                                <span className="font-heading font-black uppercase tracking-tight text-sm">Hot Deals Feed</span>
                                <span className="font-mono text-[9px] tracking-[0.25em] uppercase bg-neon/10 text-neon border border-neon/30 px-2 py-0.5">
                                    Pro+
                                </span>
                            </div>
                            <div className="text-xs text-neutral-400">
                                Top undervalued cards across eBay — auto-scanned every 90s.
                            </div>
                        </div>
                    </div>
                    <Link
                        to="/pricing"
                        data-testid="hot-deals-upgrade-btn"
                        className="bg-neon text-black font-bold uppercase tracking-[0.15em] px-4 py-2 text-xs hover:bg-neon-dim"
                    >
                        Unlock with Pro
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div data-testid="hot-deals-bar" className="mb-5 border border-white/10 bg-[#141414]">
            <div className="flex items-center justify-between px-5 py-3 border-b border-white/5">
                <div className="flex items-center gap-2">
                    <Flame size={14} className="text-neon" />
                    <span className="font-heading font-black uppercase tracking-tight text-sm">Hot Deals</span>
                    <span className="font-mono text-[9px] tracking-[0.25em] uppercase text-neutral-500">
                        Live · Pro+
                    </span>
                </div>
                <div className="flex items-center gap-3">
                    {generatedAt && (
                        <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-neutral-600 hidden sm:inline">
                            Updated {new Date(generatedAt).toLocaleTimeString()}
                        </span>
                    )}
                    <button
                        onClick={fetchDeals}
                        data-testid="hot-deals-refresh"
                        disabled={loading}
                        className="text-neutral-500 hover:text-neon disabled:opacity-50"
                        title="Refresh"
                    >
                        <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
                    </button>
                </div>
            </div>

            {error && <div className="p-4 text-alert text-xs font-mono">{error}</div>}

            {loading && deals.length === 0 ? (
                <div className="p-6 flex items-center justify-center gap-3 font-mono text-[11px] tracking-[0.25em] uppercase text-neutral-500">
                    <div className="w-3 h-3 border-2 border-neon border-t-transparent rounded-full animate-spin" />
                    Scanning eBay…
                </div>
            ) : deals.length === 0 ? (
                <div className="p-6 text-center text-sm text-neutral-500">
                    No hot deals found right now. Check back in a minute.
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <div className="flex gap-0 divide-x divide-white/5 min-w-full">
                        {deals.map((d) => (
                            <a
                                key={d.item_id}
                                data-testid={`hot-deal-${d.item_id}`}
                                href={d.item_web_url}
                                target="_blank"
                                rel="noreferrer"
                                className="group flex-shrink-0 w-60 p-3 hover:bg-white/5 transition-colors"
                            >
                                <div className="flex gap-3">
                                    {d.image_url ? (
                                        <img
                                            src={d.image_url}
                                            alt=""
                                            className="w-16 h-16 object-cover border border-white/10 flex-shrink-0"
                                            loading="lazy"
                                        />
                                    ) : (
                                        <div className="w-16 h-16 border border-white/10 bg-[#0A0A0A] flex-shrink-0" />
                                    )}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1 mb-1">
                                            <span className="bg-neon text-black font-mono text-[9px] tracking-[0.15em] font-bold px-1.5 py-0.5 uppercase">
                                                -{d.discount_pct}%
                                            </span>
                                            {d.comp_count >= 5 && (
                                                <span className="font-mono text-[9px] tracking-[0.15em] uppercase text-neutral-500">
                                                    {d.comp_count} comps
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-[11px] text-white/90 line-clamp-2 leading-snug mb-1">
                                            {d.title}
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <span className="font-heading font-black text-neon text-sm">
                                                    ${d.price.toFixed(2)}
                                                </span>
                                                <span className="font-mono text-[9px] text-neutral-500 ml-1 line-through">
                                                    ${d.card_avg.toFixed(0)}
                                                </span>
                                            </div>
                                            <ExternalLink size={10} className="text-neutral-600 group-hover:text-neon" />
                                        </div>
                                    </div>
                                </div>
                            </a>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
