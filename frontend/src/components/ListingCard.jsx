import { useEffect, useState } from "react";
import { ExternalLink, Eye, Sparkles, Briefcase, Timer } from "lucide-react";

function useCountdown(endTime) {
    const [now, setNow] = useState(Date.now());
    useEffect(() => {
        if (!endTime) return;
        const t = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(t);
    }, [endTime]);
    if (!endTime) return null;
    const end = new Date(endTime).getTime();
    const diff = end - now;
    if (diff <= 0) return "ENDED";
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m ${s}s`;
}

export default function ListingCard({ listing, onAnalyze, onWatch, onTrack }) {
    const isAuction = (listing.buying_options || []).includes("AUCTION");
    const isBIN = (listing.buying_options || []).includes("FIXED_PRICE");
    const countdown = useCountdown(isAuction ? listing.end_time : null);
    const endingSoon =
        isAuction &&
        listing.end_time &&
        new Date(listing.end_time).getTime() - Date.now() < 60 * 60 * 1000;

    return (
        <div
            data-testid={`listing-${listing.item_id}`}
            className={`bg-[#141414] border ${
                listing.is_undervalued ? "border-neon/60 neon-glow" : "border-white/10"
            } flex flex-col group hover:border-neon/40 transition-colors animate-slide-in`}
        >
            {/* Image */}
            <div className="relative aspect-square bg-[#0A0A0A] overflow-hidden">
                {listing.image_url ? (
                    <img
                        src={listing.image_url}
                        alt={listing.title}
                        className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                    />
                ) : (
                    <div className="w-full h-full flex items-center justify-center text-neutral-700 font-mono text-xs">
                        NO IMAGE
                    </div>
                )}
                {/* Badges */}
                <div className="absolute top-2 left-2 flex flex-col gap-1.5">
                    {listing.is_undervalued && (
                        <span className="bg-neon text-black font-mono text-[10px] tracking-[0.2em] uppercase font-bold px-2 py-1">
                            {listing.discount_pct}% UNDER
                        </span>
                    )}
                    {endingSoon && (
                        <span className="bg-alert text-white font-mono text-[10px] tracking-[0.2em] uppercase font-bold px-2 py-1 flex items-center gap-1">
                            <Timer size={10} /> ENDING
                        </span>
                    )}
                    {isBIN && (
                        <span className="bg-white/10 border border-white/20 text-white font-mono text-[10px] tracking-[0.2em] uppercase font-bold px-2 py-1">
                            BIN
                        </span>
                    )}
                    {isAuction && (
                        <span className="bg-white/10 border border-white/20 text-white font-mono text-[10px] tracking-[0.2em] uppercase font-bold px-2 py-1">
                            AUCTION
                        </span>
                    )}
                </div>
                {countdown && (
                    <div className="absolute top-2 right-2 bg-black/80 border border-white/20 font-mono text-[10px] tracking-[0.15em] uppercase text-white px-2 py-1">
                        {countdown}
                    </div>
                )}
            </div>

            {/* Body */}
            <div className="p-3 flex flex-col flex-1">
                <div className="text-xs text-white/90 line-clamp-2 mb-3 font-medium leading-snug min-h-[2.4em]">
                    {listing.title}
                </div>

                <div className="grid grid-cols-2 gap-2 mb-3">
                    <div>
                        <div className="font-mono text-[9px] tracking-[0.2em] uppercase text-neutral-500">Price</div>
                        <div className={`font-heading font-black text-lg ${listing.is_undervalued ? "text-neon" : "text-white"}`}>
                            ${listing.price?.toFixed(2) ?? "—"}
                        </div>
                    </div>
                    <div className="text-right">
                        <div className="font-mono text-[9px] tracking-[0.2em] uppercase text-neutral-500">
                            {listing.sold_avg ? "Sold Avg" : "Card Avg"}
                            {listing.card_comp_count > 1 && (
                                <span className="text-neutral-600"> ({listing.card_comp_count})</span>
                            )}
                        </div>
                        <div className="font-heading font-bold text-sm text-neutral-300">
                            {listing.sold_avg
                                ? `$${listing.sold_avg.toFixed(2)}`
                                : listing.market_avg
                                ? `$${listing.market_avg.toFixed(2)}`
                                : "—"}
                        </div>
                    </div>
                </div>

                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.15em] text-neutral-500 mb-3">
                    {listing.condition && <span className="truncate">{listing.condition}</span>}
                    {typeof listing.bid_count === "number" && (
                        <span className="text-neutral-300">{listing.bid_count} bid{listing.bid_count !== 1 ? "s" : ""}</span>
                    )}
                </div>

                {/* Actions */}
                <div className="mt-auto space-y-2">
                    <a
                        href={listing.item_web_url}
                        target="_blank"
                        rel="noreferrer"
                        data-testid={`buy-now-${listing.item_id}`}
                        className="flex items-center justify-center gap-2 bg-neon text-black font-bold uppercase tracking-[0.15em] px-3 py-2 text-xs hover:bg-neon-dim transition-colors"
                    >
                        <ExternalLink size={12} /> {isAuction ? "View Auction" : "Buy Now"}
                    </a>
                    <div className="grid grid-cols-3 gap-2">
                        <button
                            onClick={onAnalyze}
                            data-testid={`analyze-${listing.item_id}`}
                            className="flex items-center justify-center gap-1 border border-white/15 py-2 text-[10px] font-mono uppercase tracking-[0.15em] text-neutral-400 hover:border-neon/40 hover:text-neon transition-colors"
                            title="AI Fair Value"
                        >
                            <Sparkles size={11} /> AI
                        </button>
                        <button
                            onClick={onWatch}
                            data-testid={`watch-${listing.item_id}`}
                            className="flex items-center justify-center gap-1 border border-white/15 py-2 text-[10px] font-mono uppercase tracking-[0.15em] text-neutral-400 hover:border-neon/40 hover:text-neon transition-colors"
                            title="Add to Watchlist"
                        >
                            <Eye size={11} /> Watch
                        </button>
                        <button
                            onClick={onTrack}
                            data-testid={`track-${listing.item_id}`}
                            className="flex items-center justify-center gap-1 border border-white/15 py-2 text-[10px] font-mono uppercase tracking-[0.15em] text-neutral-400 hover:border-neon/40 hover:text-neon transition-colors"
                            title="Add to Portfolio"
                        >
                            <Briefcase size={11} /> Own
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
