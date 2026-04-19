import { Crosshair, Zap, Bell, BarChart3, Target, TrendingUp } from "lucide-react";

export default function Landing() {
    const handleLogin = () => {
        // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
        const redirectUrl = window.location.origin + "/dashboard";
        window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
    };

    return (
        <div className="min-h-screen bg-[#0A0A0A] text-white overflow-hidden">
            {/* Top Bar */}
            <header className="border-b border-white/10 px-6 lg:px-10 h-16 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Crosshair className="text-neon" size={22} strokeWidth={2.5} />
                    <span className="font-heading font-black tracking-tighter text-xl uppercase">
                        Card<span className="text-neon">Sniper</span>
                    </span>
                </div>
                <button
                    data-testid="header-login-btn"
                    onClick={handleLogin}
                    className="font-mono text-xs uppercase tracking-[0.2em] border border-white/20 px-4 py-2 hover:bg-white/5 transition-colors"
                >
                    Sign In
                </button>
            </header>

            {/* Hero */}
            <section className="relative tactical-grid border-b border-white/10">
                <div className="max-w-6xl mx-auto px-6 lg:px-10 py-20 lg:py-32">
                    <div className="flex items-center gap-2 mb-6">
                        <span className="w-2 h-2 bg-neon rounded-full pulse-dot" />
                        <span className="font-mono text-[11px] tracking-[0.3em] uppercase text-neutral-400">
                            Live eBay Marketplace · Scanning
                        </span>
                    </div>
                    <h1 className="font-heading font-black tracking-tighter uppercase text-5xl sm:text-6xl lg:text-7xl leading-[0.9] mb-6">
                        Snipe undervalued <br />
                        <span className="text-neon">sports cards</span> <br />
                        before anyone else.
                    </h1>
                    <p className="text-neutral-400 max-w-xl text-base lg:text-lg mb-10 leading-relaxed">
                        Real-time eBay scanning. AI-powered fair-value estimates. Sniper alerts when listings drop below
                        market. Your command center for spotting deals in seconds.
                    </p>
                    <div className="flex flex-col sm:flex-row items-start gap-4">
                        <button
                            data-testid="hero-cta-login"
                            onClick={handleLogin}
                            className="group relative bg-neon text-black font-bold uppercase tracking-[0.15em] px-8 py-4 text-sm hover:bg-neon-dim transition-colors neon-glow"
                        >
                            <span className="flex items-center gap-3">
                                <Target size={16} strokeWidth={3} />
                                Enter Command Center
                            </span>
                        </button>
                        <div className="font-mono text-xs text-neutral-500 pt-5">
                            Google Sign-In · No credit card
                        </div>
                    </div>
                </div>
            </section>

            {/* Stats Strip */}
            <section className="border-b border-white/10 px-6 lg:px-10">
                <div className="max-w-6xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-0">
                    {[
                        { k: "Latency", v: "<2s", s: "eBay refresh" },
                        { k: "Coverage", v: "PSA/BGS/SGC", s: "Graded cards" },
                        { k: "AI Engine", v: "Claude 4.5", s: "Sonnet pricing" },
                        { k: "Alerts", v: "Real-time", s: "Watch triggers" },
                    ].map((s, i) => (
                        <div
                            key={i}
                            className={`py-8 px-4 ${i < 3 ? "lg:border-r border-white/10" : ""} ${i < 2 ? "border-b lg:border-b-0 border-white/10" : ""}`}
                        >
                            <div className="font-mono text-[10px] tracking-[0.3em] uppercase text-neutral-500 mb-2">
                                {s.k}
                            </div>
                            <div className="font-heading font-black text-3xl lg:text-4xl tracking-tight">{s.v}</div>
                            <div className="text-xs text-neutral-400 mt-1">{s.s}</div>
                        </div>
                    ))}
                </div>
            </section>

            {/* Feature Bento */}
            <section className="px-6 lg:px-10 py-20">
                <div className="max-w-6xl mx-auto">
                    <div className="font-mono text-[11px] tracking-[0.3em] uppercase text-neutral-500 mb-4">
                        // Tactical Toolkit
                    </div>
                    <h2 className="font-heading font-black text-3xl lg:text-5xl tracking-tighter uppercase mb-12 max-w-2xl">
                        Weapons-grade sniping <span className="text-neon">for collectors</span>
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {[
                            {
                                icon: <Zap size={24} className="text-neon" />,
                                title: "Live eBay Feed",
                                body: "Scan Buy-It-Now & auctions in real time. Filter by grade, price, condition.",
                            },
                            {
                                icon: <Target size={24} className="text-neon" />,
                                title: "Undervalued Detection",
                                body: "Automatic market-avg comparison. Green tags flag deals ≥20% below market.",
                            },
                            {
                                icon: <Bell size={24} className="text-neon" />,
                                title: "Sniper Alerts",
                                body: "Watchlist triggers when cards hit your target price or auctions end with low bids.",
                            },
                            {
                                icon: <BarChart3 size={24} className="text-neon" />,
                                title: "AI Fair Value",
                                body: "Claude Sonnet 4.5 analyzes recent comps and tells you exactly what to pay.",
                            },
                            {
                                icon: <TrendingUp size={24} className="text-neon" />,
                                title: "Portfolio Tracker",
                                body: "Track buys, mark-to-market, compute unrealized P&L across your collection.",
                            },
                            {
                                icon: <Crosshair size={24} className="text-neon" />,
                                title: "Profit Calculator",
                                body: "Factor in eBay fees, shipping, and grading. Know your ROI before you hit buy.",
                            },
                        ].map((f, i) => (
                            <div
                                key={i}
                                data-testid={`feature-card-${i}`}
                                className="bg-[#141414] border border-white/10 p-6 hover:border-neon/40 transition-colors"
                            >
                                <div className="mb-4">{f.icon}</div>
                                <div className="font-heading font-bold text-lg uppercase tracking-tight mb-2">
                                    {f.title}
                                </div>
                                <div className="text-sm text-neutral-400 leading-relaxed">{f.body}</div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Final CTA */}
            <section className="border-t border-white/10 px-6 lg:px-10 py-20">
                <div className="max-w-4xl mx-auto text-center">
                    <h3 className="font-heading font-black text-3xl lg:text-5xl tracking-tighter uppercase mb-6">
                        Stop losing deals. <br />
                        <span className="text-neon">Start sniping.</span>
                    </h3>
                    <button
                        data-testid="footer-cta-login"
                        onClick={handleLogin}
                        className="bg-neon text-black font-bold uppercase tracking-[0.15em] px-10 py-4 text-sm hover:bg-neon-dim transition-colors neon-glow"
                    >
                        Launch Command Center
                    </button>
                </div>
            </section>

            <footer className="border-t border-white/10 px-6 lg:px-10 py-6 text-center font-mono text-[11px] tracking-[0.2em] uppercase text-neutral-600">
                CardSniper · Powered by eBay Browse API + Claude 4.5
            </footer>
        </div>
    );
}
