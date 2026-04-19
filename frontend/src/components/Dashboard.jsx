import { useEffect, useState, useCallback, useRef } from "react";
import { api } from "@/lib/api";
import ListingCard from "@/components/ListingCard";
import AIAnalyzer from "@/components/AIAnalyzer";
import ProfitCalculator from "@/components/ProfitCalculator";
import HotDealsBar from "@/components/HotDealsBar";
import { Search, SlidersHorizontal, RefreshCcw, Sparkles, Calculator } from "lucide-react";
import { toast } from "sonner";
import { useOutletContext } from "react-router-dom";

const GRADES = ["Any", "PSA 10", "PSA 9", "PSA 8", "BGS 9.5", "BGS 9", "SGC 10", "SGC 9.5", "Raw"];
const SORTS = [
    { value: "", label: "Relevance" },
    { value: "price", label: "Price ↑" },
    { value: "-price", label: "Price ↓" },
    { value: "ending_soon", label: "Ending Soon" },
    { value: "newest", label: "Newest" },
];
const BUYING = [
    { value: "", label: "All" },
    { value: "FIXED_PRICE", label: "Buy Now" },
    { value: "AUCTION", label: "Auction" },
];

const PRESETS = [
    "Michael Jordan PSA 10",
    "Mike Trout Rookie",
    "Pokemon Charizard PSA",
    "LeBron James Topps Chrome",
    "Tom Brady Rookie",
    "Shohei Ohtani",
];

export default function Dashboard() {
    const ctx = useOutletContext() || {};
    const user = ctx.user;
    const plan = user?.plan || "lite";
    const [query, setQuery] = useState("");
    const [grade, setGrade] = useState("Any");
    const [priceMin, setPriceMin] = useState("");
    const [priceMax, setPriceMax] = useState("");
    const [buyingOpt, setBuyingOpt] = useState("");
    const [sort, setSort] = useState("");
    const [autoRefresh, setAutoRefresh] = useState(false);

    const [listings, setListings] = useState([]);
    const [marketAvg, setMarketAvg] = useState(null);
    const [soldAvg, setSoldAvg] = useState(null);
    const [soldCount, setSoldCount] = useState(0);
    const [soldLow, setSoldLow] = useState(null);
    const [soldHigh, setSoldHigh] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [lastQuery, setLastQuery] = useState("");
    const [lastFetched, setLastFetched] = useState(null);

    const [analyzing, setAnalyzing] = useState(null); // listing object
    const [showCalc, setShowCalc] = useState(false);
    const timer = useRef(null);

    const runSearch = useCallback(async (q) => {
        const text = (q ?? query).trim();
        if (!text) {
            toast.error("Enter a search term");
            return;
        }
        setLoading(true);
        setError("");
        try {
            const params = { q: text, grade, limit: 30 };
            if (priceMin) params.price_min = priceMin;
            if (priceMax) params.price_max = priceMax;
            if (buyingOpt) params.buying_options = buyingOpt;
            if (sort) params.sort = sort;
            const res = await api.get("/search", { params });
            setListings(res.data.listings || []);
            setMarketAvg(res.data.market_avg);
            setSoldAvg(res.data.sold_avg);
            setSoldCount(res.data.sold_count || 0);
            setSoldLow(res.data.sold_low);
            setSoldHigh(res.data.sold_high);
            setLastQuery(text);
            setLastFetched(new Date());
        } catch (e) {
            const msg = e?.response?.data?.detail || "Search failed";
            setError(msg);
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    }, [query, grade, priceMin, priceMax, buyingOpt, sort]);

    useEffect(() => {
        if (timer.current) clearInterval(timer.current);
        if (autoRefresh && lastQuery) {
            timer.current = setInterval(() => runSearch(lastQuery), 30000);
        }
        return () => timer.current && clearInterval(timer.current);
    }, [autoRefresh, lastQuery, runSearch]);

    const onSubmit = (e) => {
        e.preventDefault();
        runSearch();
    };

    const addToWatchlist = async (listing) => {
        try {
            await api.post("/watchlist", {
                query: listing.title.slice(0, 80),
                grade: grade !== "Any" ? grade : null,
                max_price: listing.price,
                note: listing.item_id,
            });
            toast.success("Added to watchlist");
        } catch (err) {
            const d = err?.response?.data?.detail;
            if (d?.error === "watchlist_cap_reached") toast.error(`Watchlist cap reached (${d.cap}) — upgrade to add more`);
            else toast.error("Failed to add");
        }
    };

    const addToPortfolio = async (listing) => {
        try {
            await api.post("/portfolio", {
                title: listing.title,
                image_url: listing.image_url,
                grade: grade !== "Any" ? grade : null,
                purchase_price: listing.price,
                current_value: soldAvg || marketAvg || listing.price,
            });
            toast.success("Added to portfolio");
        } catch (err) {
            const d = err?.response?.data?.detail;
            if (d?.error === "portfolio_cap_reached") toast.error(`Portfolio cap reached (${d.cap}) — upgrade to add more`);
            else toast.error("Failed to add");
        }
    };

    return (
        <div className="px-4 lg:px-6 py-6">
            {/* Hot Deals Bar (Pro+) */}
            <HotDealsBar plan={plan} />

            {/* Search Bar */}
            <form onSubmit={onSubmit} className="mb-6" data-testid="search-form">
                <div className="flex flex-col lg:flex-row gap-3">
                    <div className="flex-1 flex items-center gap-0 border border-white/15 bg-[#141414] focus-within:border-neon/60 transition-colors">
                        <Search size={16} className="text-neutral-500 ml-4" />
                        <input
                            data-testid="search-input"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder='Search eg. "Michael Jordan 1986 Fleer PSA 10"'
                            className="flex-1 bg-transparent px-3 py-3 outline-none font-heading uppercase tracking-wide placeholder:text-neutral-600 text-sm"
                        />
                        <button
                            type="submit"
                            data-testid="search-btn"
                            className="bg-neon text-black font-bold uppercase tracking-[0.15em] px-6 py-3 text-xs hover:bg-neon-dim transition-colors"
                            disabled={loading}
                        >
                            {loading ? "Scanning…" : "Snipe"}
                        </button>
                    </div>
                    <button
                        type="button"
                        data-testid="calc-btn"
                        onClick={() => setShowCalc(true)}
                        className="flex items-center gap-2 border border-white/15 px-4 py-3 font-mono text-[11px] uppercase tracking-[0.2em] text-neutral-300 hover:border-neon/40 hover:text-neon"
                    >
                        <Calculator size={14} /> Profit Calc
                    </button>
                </div>

                {/* Filters Row */}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 text-neutral-500">
                        <SlidersHorizontal size={14} />
                        <span className="font-mono text-[10px] tracking-[0.25em] uppercase">Filters</span>
                    </div>
                    <Select testid="filter-grade" label="Grade" value={grade} onChange={setGrade} options={GRADES.map((g) => ({ value: g, label: g }))} />
                    <NumInput testid="filter-pmin" placeholder="Min $" value={priceMin} onChange={setPriceMin} />
                    <NumInput testid="filter-pmax" placeholder="Max $" value={priceMax} onChange={setPriceMax} />
                    <Select testid="filter-buying" label="Type" value={buyingOpt} onChange={setBuyingOpt} options={BUYING} />
                    <Select testid="filter-sort" label="Sort" value={sort} onChange={setSort} options={SORTS} />
                    <label className="flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] uppercase text-neutral-400 cursor-pointer ml-auto">
                        <input
                            data-testid="auto-refresh-toggle"
                            type="checkbox"
                            checked={autoRefresh}
                            onChange={(e) => setAutoRefresh(e.target.checked)}
                            className="accent-neon"
                        />
                        Auto 30s
                    </label>
                    {lastQuery && (
                        <button
                            type="button"
                            data-testid="manual-refresh-btn"
                            onClick={() => runSearch(lastQuery)}
                            className="p-2 border border-white/10 hover:border-neon/40 hover:text-neon text-neutral-400"
                        >
                            <RefreshCcw size={12} />
                        </button>
                    )}
                </div>

                {/* Preset chips */}
                {!lastQuery && (
                    <div className="mt-4 flex flex-wrap gap-2" data-testid="preset-chips">
                        <span className="font-mono text-[10px] tracking-[0.25em] uppercase text-neutral-600 py-1.5">Try:</span>
                        {PRESETS.map((p) => (
                            <button
                                key={p}
                                type="button"
                                onClick={() => { setQuery(p); runSearch(p); }}
                                className="text-xs border border-white/10 px-3 py-1.5 hover:border-neon/40 hover:text-neon text-neutral-400"
                            >
                                {p}
                            </button>
                        ))}
                    </div>
                )}
            </form>

            {/* Header / stats */}
            {lastQuery && (
                <div className="flex items-end justify-between mb-5 pb-4 border-b border-white/10 gap-4 flex-wrap">
                    <div>
                        <div className="font-mono text-[10px] tracking-[0.3em] uppercase text-neutral-500 mb-1">
                            Results · {lastQuery}
                        </div>
                        <div className="font-heading font-black text-2xl lg:text-3xl tracking-tight">
                            {listings.length} <span className="text-neutral-500">listings</span>
                        </div>
                    </div>
                    <div className="flex items-end gap-6">
                        <div className="text-right">
                            <div className="font-mono text-[10px] tracking-[0.3em] uppercase text-neutral-500 mb-1">
                                Active Avg
                            </div>
                            <div className="font-heading font-black text-xl lg:text-2xl text-neutral-300">
                                {marketAvg ? `$${marketAvg.toFixed(2)}` : "—"}
                            </div>
                        </div>
                        <div className="text-right border-l border-white/10 pl-6">
                            <div className="font-mono text-[10px] tracking-[0.3em] uppercase text-neutral-500 mb-1">
                                Sold Avg ({soldCount || 0})
                            </div>
                            <div className="font-heading font-black text-xl lg:text-2xl text-neon">
                                {soldAvg ? `$${soldAvg.toFixed(2)}` : "—"}
                            </div>
                            {soldAvg && soldLow && soldHigh && (
                                <div className="font-mono text-[10px] text-neutral-500 mt-0.5">
                                    ${soldLow.toFixed(0)}–${soldHigh.toFixed(0)}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Results Grid */}
            {error && (
                <div className="p-6 border border-alert/30 text-alert font-mono text-xs" data-testid="search-error">
                    {error}
                </div>
            )}

            {listings.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4" data-testid="results-grid">
                    {listings.map((l) => (
                        <ListingCard
                            key={l.item_id}
                            listing={l}
                            onAnalyze={() => setAnalyzing({ ...l, comps: listings.slice(0, 10) })}
                            onWatch={() => addToWatchlist(l)}
                            onTrack={() => addToPortfolio(l)}
                        />
                    ))}
                </div>
            ) : (
                !loading && lastQuery && !error && (
                    <div className="p-12 text-center border border-white/10 bg-[#141414]">
                        <div className="font-mono text-[10px] tracking-[0.3em] uppercase text-neutral-500 mb-2">No Results</div>
                        <div className="text-neutral-400">Try adjusting filters or search terms.</div>
                    </div>
                )
            )}

            {!lastQuery && !loading && (
                <div className="p-12 text-center border border-white/10 bg-[#141414]" data-testid="empty-state">
                    <Sparkles size={28} className="text-neon mx-auto mb-4" />
                    <div className="font-heading font-black text-xl uppercase tracking-tight mb-2">
                        Ready to Snipe
                    </div>
                    <div className="text-sm text-neutral-400 max-w-md mx-auto">
                        Search eBay for sports cards by player, year, or grade. Undervalued listings are automatically
                        flagged in <span className="text-neon font-bold">neon green</span>.
                    </div>
                </div>
            )}

            {lastFetched && (
                <div className="mt-6 font-mono text-[10px] tracking-[0.2em] uppercase text-neutral-600 text-right">
                    Last fetched {lastFetched.toLocaleTimeString()}
                </div>
            )}

            {analyzing && <AIAnalyzer listing={analyzing} onClose={() => setAnalyzing(null)} />}
            {showCalc && <ProfitCalculator onClose={() => setShowCalc(false)} />}
        </div>
    );
}

function Select({ value, onChange, options, label, testid }) {
    return (
        <div className="flex items-center gap-2">
            <label className="font-mono text-[10px] tracking-[0.2em] uppercase text-neutral-500">{label}</label>
            <select
                data-testid={testid}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="bg-[#141414] border border-white/15 px-2 py-1.5 text-xs focus:border-neon/50 outline-none"
            >
                {options.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                ))}
            </select>
        </div>
    );
}

function NumInput({ value, onChange, placeholder, testid }) {
    return (
        <input
            data-testid={testid}
            type="number"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="bg-[#141414] border border-white/15 px-2 py-1.5 text-xs w-24 focus:border-neon/50 outline-none font-mono"
        />
    );
}
