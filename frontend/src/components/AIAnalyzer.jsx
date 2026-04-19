import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { X, Sparkles, TrendingUp, TrendingDown, Minus } from "lucide-react";

export default function AIAnalyzer({ listing, onClose }) {
    const [loading, setLoading] = useState(true);
    const [result, setResult] = useState(null);
    const [error, setError] = useState("");

    useEffect(() => {
        (async () => {
            try {
                const comps = (listing.comps || []).map((c) => ({
                    title: c.title,
                    price: c.price,
                    condition: c.condition,
                }));
                const res = await api.post("/ai/estimate", {
                    title: listing.title,
                    current_price: listing.price,
                    condition: listing.condition,
                    recent_comps: comps,
                });
                setResult(res.data);
            } catch (e) {
                const d = e?.response?.data?.detail;
                if (d?.error === "ai_daily_cap_reached") {
                    setError(`Daily AI estimates cap reached (${d.cap}). Upgrade plan for more.`);
                } else {
                    setError((typeof d === "string" ? d : null) || "AI estimate failed");
                }
            } finally {
                setLoading(false);
            }
        })();
    }, [listing]);

    const verdict = result?.verdict || "FAIR";
    const verdictMeta = {
        UNDERVALUED: { color: "text-neon", bg: "bg-neon/10 border-neon/30", Icon: TrendingDown },
        FAIR: { color: "text-white", bg: "bg-white/5 border-white/20", Icon: Minus },
        OVERVALUED: { color: "text-alert", bg: "bg-alert/10 border-alert/30", Icon: TrendingUp },
    }[verdict] || { color: "text-white", bg: "bg-white/5", Icon: Minus };

    return (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur flex items-center justify-center p-4" data-testid="ai-analyzer-modal">
            <div className="bg-[#141414] border border-white/10 w-full max-w-2xl max-h-[85vh] overflow-y-auto">
                <div className="border-b border-white/10 px-5 py-4 flex items-center justify-between sticky top-0 bg-[#141414] z-10">
                    <div className="flex items-center gap-2">
                        <Sparkles size={16} className="text-neon" />
                        <span className="font-heading font-black uppercase tracking-tight">AI Fair-Value Analysis</span>
                    </div>
                    <button
                        onClick={onClose}
                        data-testid="ai-analyzer-close"
                        className="p-1 text-neutral-400 hover:text-alert"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="p-5">
                    <div className="flex gap-4 mb-6 pb-6 border-b border-white/10">
                        {listing.image_url && (
                            <img src={listing.image_url} alt="" className="w-24 h-24 object-cover border border-white/10" />
                        )}
                        <div className="flex-1">
                            <div className="font-mono text-[10px] tracking-[0.25em] uppercase text-neutral-500 mb-1">Card</div>
                            <div className="text-sm font-medium text-white line-clamp-2">{listing.title}</div>
                            <div className="mt-2 flex items-center gap-4">
                                <div>
                                    <div className="font-mono text-[10px] tracking-[0.25em] uppercase text-neutral-500">Listed</div>
                                    <div className="font-heading font-black text-lg">${listing.price?.toFixed(2)}</div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {loading && (
                        <div className="flex flex-col items-center py-12 gap-4">
                            <div className="w-10 h-10 border-2 border-neon border-t-transparent rounded-full animate-spin" />
                            <div className="font-mono text-[11px] tracking-[0.25em] uppercase text-neutral-400">
                                Claude Sonnet 4.5 Analyzing…
                            </div>
                        </div>
                    )}

                    {error && !loading && (
                        <div className="p-4 border border-alert/30 text-alert text-sm">{error}</div>
                    )}

                    {result && !loading && (
                        <div className="space-y-5" data-testid="ai-result">
                            <div className={`border ${verdictMeta.bg} p-5 flex items-center gap-4`}>
                                <verdictMeta.Icon size={36} className={verdictMeta.color} />
                                <div>
                                    <div className="font-mono text-[10px] tracking-[0.3em] uppercase text-neutral-400">Verdict</div>
                                    <div className={`font-heading font-black text-3xl uppercase tracking-tight ${verdictMeta.color}`}>
                                        {verdict}
                                    </div>
                                </div>
                                <div className="ml-auto text-right">
                                    <div className="font-mono text-[10px] tracking-[0.3em] uppercase text-neutral-400">Confidence</div>
                                    <div className="font-heading font-black text-3xl">{result.confidence ?? "—"}%</div>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-0 border border-white/10">
                                <Stat label="Fair Value" value={result.fair_value ? `$${Number(result.fair_value).toFixed(2)}` : "—"} />
                                <Stat label="Low" value={result.low ? `$${Number(result.low).toFixed(2)}` : "—"} divider />
                                <Stat label="High" value={result.high ? `$${Number(result.high).toFixed(2)}` : "—"} divider />
                            </div>

                            {result.rationale && (
                                <div>
                                    <div className="font-mono text-[10px] tracking-[0.3em] uppercase text-neutral-500 mb-2">
                                        Rationale
                                    </div>
                                    <div className="text-sm text-neutral-300 leading-relaxed">{result.rationale}</div>
                                </div>
                            )}
                            {result.raw && (
                                <pre className="text-xs text-neutral-400 bg-[#0A0A0A] border border-white/10 p-3 whitespace-pre-wrap font-mono">
{result.raw}
                                </pre>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

function Stat({ label, value, divider }) {
    return (
        <div className={`p-4 ${divider ? "border-l border-white/10" : ""}`}>
            <div className="font-mono text-[10px] tracking-[0.25em] uppercase text-neutral-500 mb-1">{label}</div>
            <div className="font-heading font-black text-xl">{value}</div>
        </div>
    );
}
