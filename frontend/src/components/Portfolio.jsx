import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Plus, Trash2, Briefcase, TrendingUp, TrendingDown, ExternalLink, Link2 } from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router-dom";

export default function Portfolio() {
    const [data, setData] = useState({ items: [], total_cost: 0, total_value: 0, profit: 0, profit_pct: 0 });
    const [loading, setLoading] = useState(true);
    const [me, setMe] = useState(null);
    const [ebayListings, setEbayListings] = useState(null);
    const [ebayLoading, setEbayLoading] = useState(false);
    const [ebayError, setEbayError] = useState("");
    const [form, setForm] = useState({
        title: "", grade: "", purchase_price: "", current_value: "", acquired_date: "", image_url: "",
    });
    const [editing, setEditing] = useState({});

    const load = async () => {
        setLoading(true);
        try {
            const [r, u] = await Promise.all([api.get("/portfolio"), api.get("/auth/me")]);
            setData(r.data);
            setMe(u.data);
        } finally { setLoading(false); }
    };
    useEffect(() => { load(); }, []);

    const loadEbayListings = async () => {
        setEbayLoading(true);
        setEbayError("");
        try {
            const r = await api.get("/ebay/my-listings");
            setEbayListings(r.data.items || []);
        } catch (e) {
            const d = e?.response?.data?.detail;
            if (d?.error === "plan_upgrade_required") setEbayError("Elite plan required to connect eBay account.");
            else setEbayError("Failed to fetch eBay listings.");
        } finally {
            setEbayLoading(false);
        }
    };

    const add = async (e) => {
        e.preventDefault();
        if (!form.title.trim() || !form.purchase_price) return toast.error("Title & price required");
        try {
            await api.post("/portfolio", {
                title: form.title.trim(),
                grade: form.grade || null,
                purchase_price: parseFloat(form.purchase_price),
                current_value: form.current_value ? parseFloat(form.current_value) : null,
                acquired_date: form.acquired_date || null,
                image_url: form.image_url || null,
            });
            setForm({ title: "", grade: "", purchase_price: "", current_value: "", acquired_date: "", image_url: "" });
            toast.success("Added to portfolio");
            load();
        } catch (err) {
            const d = err?.response?.data?.detail;
            if (d?.error === "portfolio_cap_reached") {
                toast.error(`Portfolio cap reached (${d.cap}) — upgrade plan to add more`);
            } else { toast.error("Failed"); }
        }
    };

    const remove = async (id) => {
        try {
            await api.delete(`/portfolio/${id}`);
            toast.success("Removed");
            load();
        } catch { toast.error("Failed"); }
    };

    const saveValue = async (id) => {
        const v = parseFloat(editing[id]);
        if (isNaN(v)) return;
        try {
            await api.patch(`/portfolio/${id}`, { current_value: v });
            toast.success("Updated");
            setEditing((e) => { const n = { ...e }; delete n[id]; return n; });
            load();
        } catch { toast.error("Failed"); }
    };

    const isProfit = data.profit >= 0;

    return (
        <div className="px-4 lg:px-6 py-6" data-testid="portfolio-page">
            <div className="mb-6">
                <div className="font-mono text-[10px] tracking-[0.3em] uppercase text-neutral-500 mb-1">// Holdings</div>
                <h1 className="font-heading font-black text-3xl lg:text-5xl tracking-tighter uppercase">
                    Port<span className="text-neon">folio</span>
                </h1>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-0 border border-white/10 mb-6">
                <Stat label="Cost Basis" value={`$${data.total_cost.toFixed(2)}`} />
                <Stat label="Market Value" value={`$${data.total_value.toFixed(2)}`} divider />
                <Stat
                    label="Unrealized P&L"
                    value={`${isProfit ? "+" : ""}$${data.profit.toFixed(2)}`}
                    color={isProfit ? "text-neon" : "text-alert"}
                    divider
                    icon={isProfit ? TrendingUp : TrendingDown}
                />
                <Stat
                    label="ROI"
                    value={`${isProfit ? "+" : ""}${data.profit_pct.toFixed(2)}%`}
                    color={isProfit ? "text-neon" : "text-alert"}
                    divider
                />
            </div>

            {/* Add form */}
            <form
                onSubmit={add}
                className="bg-[#141414] border border-white/10 p-4 mb-6 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                data-testid="portfolio-form"
            >
                <div className="md:col-span-4">
                    <Label>Title</Label>
                    <input
                        data-testid="pf-title"
                        value={form.title}
                        onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                        placeholder="e.g. 2018 Topps Chrome Ohtani RC"
                        className="w-full bg-[#0A0A0A] border border-white/15 px-3 py-2 text-sm focus:border-neon/50 outline-none"
                    />
                </div>
                <div className="md:col-span-2">
                    <Label>Grade</Label>
                    <input
                        data-testid="pf-grade"
                        value={form.grade}
                        onChange={(e) => setForm((f) => ({ ...f, grade: e.target.value }))}
                        placeholder="PSA 10"
                        className="w-full bg-[#0A0A0A] border border-white/15 px-3 py-2 text-sm focus:border-neon/50 outline-none"
                    />
                </div>
                <div className="md:col-span-2">
                    <Label>Purchase $</Label>
                    <input
                        data-testid="pf-purchase"
                        type="number"
                        step="0.01"
                        value={form.purchase_price}
                        onChange={(e) => setForm((f) => ({ ...f, purchase_price: e.target.value }))}
                        className="w-full bg-[#0A0A0A] border border-white/15 px-3 py-2 text-sm focus:border-neon/50 outline-none font-mono"
                    />
                </div>
                <div className="md:col-span-2">
                    <Label>Current $</Label>
                    <input
                        data-testid="pf-current"
                        type="number"
                        step="0.01"
                        value={form.current_value}
                        onChange={(e) => setForm((f) => ({ ...f, current_value: e.target.value }))}
                        className="w-full bg-[#0A0A0A] border border-white/15 px-3 py-2 text-sm focus:border-neon/50 outline-none font-mono"
                    />
                </div>
                <button
                    type="submit"
                    data-testid="pf-add-btn"
                    className="md:col-span-2 flex items-center justify-center gap-1 bg-neon text-black font-bold uppercase tracking-[0.15em] py-2 text-xs hover:bg-neon-dim"
                >
                    <Plus size={14} /> Add Card
                </button>
            </form>

            {loading ? (
                <div className="p-8 text-center text-neutral-500 font-mono text-xs uppercase">Loading…</div>
            ) : data.items.length === 0 ? (
                <div className="p-12 text-center border border-white/10 bg-[#141414]">
                    <Briefcase size={28} className="text-neutral-700 mx-auto mb-4" />
                    <div className="font-heading font-black text-xl uppercase tracking-tight mb-2">No Cards Yet</div>
                    <div className="text-sm text-neutral-400">Log purchases to track unrealized P&L.</div>
                </div>
            ) : (
                <div className="border border-white/10">
                    <div className="grid grid-cols-12 gap-2 px-4 py-3 border-b border-white/10 bg-[#0A0A0A] font-mono text-[10px] tracking-[0.25em] uppercase text-neutral-500">
                        <div className="col-span-4">Card</div>
                        <div className="col-span-1">Grade</div>
                        <div className="col-span-2">Purchase</div>
                        <div className="col-span-2">Current</div>
                        <div className="col-span-2">P&L</div>
                        <div className="col-span-1 text-right">—</div>
                    </div>
                    {data.items.map((it) => {
                        const pnl = (it.current_value ?? it.purchase_price) - it.purchase_price;
                        const pnlPct = it.purchase_price ? (pnl / it.purchase_price) * 100 : 0;
                        const pos = pnl >= 0;
                        return (
                            <div
                                key={it.id}
                                data-testid={`pf-row-${it.id}`}
                                className="grid grid-cols-12 gap-2 px-4 py-3 border-b border-white/5 hover:bg-white/5 items-center"
                            >
                                <div className="col-span-4 flex items-center gap-3 min-w-0">
                                    {it.image_url && (
                                        <img src={it.image_url} alt="" className="w-10 h-10 object-cover border border-white/10 flex-shrink-0" />
                                    )}
                                    <div className="text-sm truncate">{it.title}</div>
                                </div>
                                <div className="col-span-1 font-mono text-[10px] text-neutral-300">{it.grade || "—"}</div>
                                <div className="col-span-2 font-mono text-sm">${it.purchase_price.toFixed(2)}</div>
                                <div className="col-span-2">
                                    {editing[it.id] !== undefined ? (
                                        <input
                                            data-testid={`pf-value-edit-${it.id}`}
                                            type="number"
                                            step="0.01"
                                            value={editing[it.id]}
                                            onChange={(e) => setEditing((s) => ({ ...s, [it.id]: e.target.value }))}
                                            onBlur={() => saveValue(it.id)}
                                            onKeyDown={(e) => e.key === "Enter" && saveValue(it.id)}
                                            autoFocus
                                            className="w-full bg-[#0A0A0A] border border-neon/50 px-2 py-1 text-sm font-mono outline-none"
                                        />
                                    ) : (
                                        <button
                                            onClick={() => setEditing((s) => ({ ...s, [it.id]: String(it.current_value ?? it.purchase_price) }))}
                                            data-testid={`pf-value-btn-${it.id}`}
                                            className="font-mono text-sm hover:text-neon"
                                        >
                                            ${(it.current_value ?? it.purchase_price).toFixed(2)}
                                        </button>
                                    )}
                                </div>
                                <div className={`col-span-2 font-mono text-sm font-bold ${pos ? "text-neon" : "text-alert"}`}>
                                    {pos ? "+" : ""}${pnl.toFixed(2)}
                                    <span className="text-[10px] ml-1 opacity-70">({pos ? "+" : ""}{pnlPct.toFixed(1)}%)</span>
                                </div>
                                <div className="col-span-1 text-right">
                                    <button
                                        data-testid={`pf-del-${it.id}`}
                                        onClick={() => remove(it.id)}
                                        className="p-1.5 border border-white/10 hover:border-alert/50 hover:text-alert text-neutral-400"
                                    >
                                        <Trash2 size={12} />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* eBay Connect (Elite) */}
            <div className="mt-10 pt-8 border-t border-white/10" data-testid="ebay-connect-section">
                <div className="flex items-end justify-between mb-4 flex-wrap gap-3">
                    <div>
                        <div className="font-mono text-[10px] tracking-[0.3em] uppercase text-neutral-500 mb-1">// Connected Account</div>
                        <h2 className="font-heading font-black text-2xl lg:text-3xl tracking-tighter uppercase">
                            My eBay <span className="text-neon">Active Listings</span>
                        </h2>
                    </div>
                    {me?.features?.ebay_connect ? (
                        <button
                            data-testid="load-ebay-listings-btn"
                            onClick={loadEbayListings}
                            disabled={ebayLoading}
                            className="flex items-center gap-2 bg-neon text-black font-bold uppercase tracking-[0.15em] px-4 py-2 text-xs hover:bg-neon-dim disabled:opacity-50"
                        >
                            <Link2 size={14} />
                            {ebayLoading ? "Loading…" : ebayListings ? "Refresh" : "Fetch My Listings"}
                        </button>
                    ) : (
                        <Link
                            to="/pricing"
                            data-testid="upgrade-for-ebay-btn"
                            className="flex items-center gap-2 border border-neon/50 text-neon font-bold uppercase tracking-[0.15em] px-4 py-2 text-xs hover:bg-neon/5"
                        >
                            Upgrade to Elite
                        </Link>
                    )}
                </div>

                {!me?.features?.ebay_connect && (
                    <div className="p-8 text-center border border-white/10 bg-[#141414]">
                        <Link2 size={28} className="text-neutral-700 mx-auto mb-4" />
                        <div className="font-heading font-black text-lg uppercase tracking-tight mb-2">Elite Feature</div>
                        <div className="text-sm text-neutral-400 mb-4 max-w-md mx-auto">
                            Connect your eBay account to automatically pull in your active listings and track them alongside your owned cards.
                        </div>
                    </div>
                )}

                {ebayError && <div className="p-4 border border-alert/30 text-alert text-sm">{ebayError}</div>}

                {ebayListings && ebayListings.length === 0 && (
                    <div className="p-6 text-center border border-white/10 bg-[#141414] text-sm text-neutral-400">
                        No active eBay listings found for your account.
                    </div>
                )}

                {ebayListings && ebayListings.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4" data-testid="ebay-listings-grid">
                        {ebayListings.map((it) => (
                            <a
                                key={it.item_id}
                                href={it.item_web_url}
                                target="_blank"
                                rel="noreferrer"
                                data-testid={`ebay-listing-${it.item_id}`}
                                className="bg-[#141414] border border-white/10 hover:border-neon/40 transition-colors group flex flex-col"
                            >
                                <div className="aspect-square bg-[#0A0A0A] overflow-hidden">
                                    {it.image_url ? (
                                        <img src={it.image_url} alt="" className="w-full h-full object-contain group-hover:scale-105 transition-transform" loading="lazy" />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center text-neutral-700 font-mono text-xs">NO IMAGE</div>
                                    )}
                                </div>
                                <div className="p-3 flex-1 flex flex-col">
                                    <div className="text-xs text-white/90 line-clamp-2 mb-2 font-medium leading-snug min-h-[2.4em]">
                                        {it.title}
                                    </div>
                                    <div className="flex items-center justify-between mt-auto">
                                        <div>
                                            <div className="font-mono text-[9px] tracking-[0.2em] uppercase text-neutral-500">Price</div>
                                            <div className="font-heading font-black text-base">${it.price?.toFixed?.(2) ?? it.price}</div>
                                        </div>
                                        <ExternalLink size={12} className="text-neutral-500 group-hover:text-neon" />
                                    </div>
                                    {(it.watch_count || it.sold_count) && (
                                        <div className="mt-2 pt-2 border-t border-white/5 flex justify-between font-mono text-[10px] text-neutral-500">
                                            {it.watch_count && <span>{it.watch_count} watchers</span>}
                                            {it.sold_count && <span>{it.sold_count} sold</span>}
                                        </div>
                                    )}
                                </div>
                            </a>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

const Label = ({ children }) => (
    <label className="font-mono text-[10px] tracking-[0.25em] uppercase text-neutral-500 block mb-1">{children}</label>
);

function Stat({ label, value, divider, color, icon: Icon }) {
    return (
        <div className={`p-5 ${divider ? "border-l border-white/10" : ""}`}>
            <div className="font-mono text-[10px] tracking-[0.3em] uppercase text-neutral-500 mb-2 flex items-center gap-1">
                {Icon && <Icon size={11} />}
                {label}
            </div>
            <div className={`font-heading font-black text-2xl lg:text-3xl ${color || "text-white"}`}>{value}</div>
        </div>
    );
}
