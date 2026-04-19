import { useEffect, useState, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import { Check, X, Crosshair, Zap, Crown, Sparkles } from "lucide-react";
import { toast } from "sonner";

const PLAN_META = {
    lite: { icon: Crosshair, tagline: "Start sniping — free forever" },
    pro: { icon: Zap, tagline: "For serious flippers" },
    elite: { icon: Crown, tagline: "Full command center unlocked" },
};

export default function Pricing() {
    const [plans, setPlans] = useState(null);
    const [me, setMe] = useState(null);
    const [loadingCheckout, setLoadingCheckout] = useState(null);
    const [polling, setPolling] = useState(false);
    const location = useLocation();
    const navigate = useNavigate();

    const fetchAll = useCallback(async () => {
        try {
            const [p, m] = await Promise.all([api.get("/plans"), api.get("/auth/me")]);
            setPlans(p.data);
            setMe(m.data);
        } catch {
            /* handled */
        }
    }, []);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    // Handle post-Stripe return
    useEffect(() => {
        const qs = new URLSearchParams(location.search);
        const sessionId = qs.get("session_id");
        if (!sessionId) return;
        setPolling(true);
        let attempts = 0;
        const poll = async () => {
            attempts++;
            try {
                const r = await api.get(`/billing/status/${sessionId}`);
                if (r.data.payment_status === "paid") {
                    toast.success(`Upgraded to ${r.data.plan?.toUpperCase()}`);
                    setPolling(false);
                    navigate("/pricing", { replace: true });
                    fetchAll();
                    return;
                }
                if (r.data.status === "expired") {
                    toast.error("Payment session expired");
                    setPolling(false);
                    navigate("/pricing", { replace: true });
                    return;
                }
                if (attempts < 10) setTimeout(poll, 2000);
                else { setPolling(false); toast.error("Payment status check timed out"); }
            } catch {
                if (attempts < 10) setTimeout(poll, 2000);
                else { setPolling(false); }
            }
        };
        poll();
    }, [location.search, fetchAll, navigate]);

    const upgrade = async (planId) => {
        if (planId === "lite") return;
        setLoadingCheckout(planId);
        try {
            const res = await api.post("/billing/checkout", {
                plan: planId,
                origin_url: window.location.origin,
            });
            window.location.href = res.data.url;
        } catch (e) {
            toast.error("Failed to start checkout");
            setLoadingCheckout(null);
        }
    };

    if (!plans || !me) {
        return (
            <div className="min-h-[60vh] flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-neon border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    const order = ["lite", "pro", "elite"];
    const currentPlan = me.plan;

    return (
        <div className="px-4 lg:px-6 py-8" data-testid="pricing-page">
            <div className="max-w-5xl mx-auto">
                <div className="text-center mb-10">
                    <div className="font-mono text-[10px] tracking-[0.3em] uppercase text-neutral-500 mb-2">// Unlock More Firepower</div>
                    <h1 className="font-heading font-black text-4xl lg:text-6xl tracking-tighter uppercase mb-3">
                        Choose Your <span className="text-neon">Arsenal</span>
                    </h1>
                    <p className="text-neutral-400 max-w-xl mx-auto">
                        Start free. Upgrade when you're sniping deals daily.
                    </p>
                    {polling && (
                        <div className="mt-4 inline-flex items-center gap-2 font-mono text-xs text-neon">
                            <div className="w-3 h-3 border-2 border-neon border-t-transparent rounded-full animate-spin" />
                            Processing payment…
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6">
                    {order.map((id) => {
                        const p = plans[id];
                        const meta = PLAN_META[id];
                        const Icon = meta.icon;
                        const active = currentPlan === id;
                        const highlighted = id === "pro";
                        const features = [
                            { label: "Watchlist items", val: p.watchlist_cap >= 100000 ? "Unlimited" : p.watchlist_cap },
                            { label: "Portfolio items", val: p.portfolio_cap >= 100000 ? "Unlimited" : p.portfolio_cap },
                            { label: "AI estimates / day", val: p.ai_daily >= 100000 ? "Unlimited" : p.ai_daily },
                            { label: "Auto-refresh", val: p.auto_refresh, bool: true },
                            { label: "Priority sniper alerts", val: p.priority_alerts, bool: true },
                            { label: "Connect eBay account", val: p.ebay_connect, bool: true },
                        ];
                        return (
                            <div
                                key={id}
                                data-testid={`plan-${id}`}
                                className={`relative bg-[#141414] border ${
                                    highlighted ? "border-neon neon-glow" : "border-white/10"
                                } p-6 flex flex-col`}
                            >
                                {highlighted && (
                                    <div className="absolute -top-3 left-6 bg-neon text-black font-mono text-[10px] tracking-[0.25em] uppercase font-bold px-2 py-1">
                                        Most Popular
                                    </div>
                                )}
                                <div className="flex items-center gap-2 mb-4">
                                    <Icon size={20} className={highlighted ? "text-neon" : "text-white"} />
                                    <span className="font-heading font-black text-2xl uppercase tracking-tight">
                                        {p.name}
                                    </span>
                                </div>
                                <div className="mb-1">
                                    <span className="font-heading font-black text-5xl">
                                        ${p.price.toFixed(0)}
                                    </span>
                                    <span className="font-mono text-xs text-neutral-400 ml-1">/mo</span>
                                </div>
                                <div className="text-sm text-neutral-400 mb-6">{meta.tagline}</div>
                                <ul className="space-y-3 mb-8 flex-1">
                                    {features.map((f, i) => (
                                        <li key={i} className="flex items-start gap-2 text-sm">
                                            {f.bool ? (
                                                f.val ? (
                                                    <Check size={16} className="text-neon flex-shrink-0 mt-0.5" />
                                                ) : (
                                                    <X size={16} className="text-neutral-700 flex-shrink-0 mt-0.5" />
                                                )
                                            ) : (
                                                <Check size={16} className="text-neon flex-shrink-0 mt-0.5" />
                                            )}
                                            <span className={f.bool && !f.val ? "text-neutral-600" : "text-neutral-200"}>
                                                {f.bool ? f.label : (
                                                    <>
                                                        <span className="font-mono font-bold">{f.val}</span> {f.label}
                                                    </>
                                                )}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                                {active ? (
                                    <div
                                        data-testid={`current-plan-${id}`}
                                        className="w-full text-center border border-neon/50 text-neon font-mono text-xs uppercase tracking-[0.2em] py-3"
                                    >
                                        Current Plan
                                    </div>
                                ) : id === "lite" ? (
                                    <div className="w-full text-center border border-white/10 text-neutral-500 font-mono text-xs uppercase tracking-[0.2em] py-3">
                                        Default
                                    </div>
                                ) : (
                                    <button
                                        data-testid={`upgrade-${id}-btn`}
                                        onClick={() => upgrade(id)}
                                        disabled={loadingCheckout === id}
                                        className={`w-full font-bold uppercase tracking-[0.2em] text-xs py-3 ${
                                            highlighted
                                                ? "bg-neon text-black hover:bg-neon-dim"
                                                : "bg-white text-black hover:bg-neutral-200"
                                        } transition-colors disabled:opacity-50`}
                                    >
                                        {loadingCheckout === id ? "Redirecting…" : `Upgrade to ${p.name}`}
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>

                <div className="mt-12 text-center">
                    <div className="inline-flex items-center gap-2 text-xs text-neutral-500 font-mono uppercase tracking-[0.2em]">
                        <Sparkles size={14} className="text-neon" />
                        Secure payment via Stripe · Cancel anytime
                    </div>
                </div>
            </div>
        </div>
    );
}
