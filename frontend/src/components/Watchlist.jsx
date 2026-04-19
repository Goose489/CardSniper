import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Plus, Trash2, Eye } from "lucide-react";
import { toast } from "sonner";

const GRADES = ["Any", "PSA 10", "PSA 9", "PSA 8", "BGS 9.5", "BGS 9", "SGC 10", "SGC 9.5", "Raw"];

export default function Watchlist() {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [form, setForm] = useState({ query: "", grade: "Any", max_price: "", note: "" });
    const [saving, setSaving] = useState(false);

    const load = async () => {
        setLoading(true);
        try {
            const r = await api.get("/watchlist");
            setItems(r.data || []);
        } finally {
            setLoading(false);
        }
    };
    useEffect(() => { load(); }, []);

    const add = async (e) => {
        e.preventDefault();
        if (!form.query.trim()) return toast.error("Query required");
        setSaving(true);
        try {
            const payload = {
                query: form.query.trim(),
                grade: form.grade !== "Any" ? form.grade : null,
                max_price: form.max_price ? parseFloat(form.max_price) : null,
                note: form.note || null,
            };
            await api.post("/watchlist", payload);
            setForm({ query: "", grade: "Any", max_price: "", note: "" });
            toast.success("Watch added");
            load();
        } catch (err) {
            const d = err?.response?.data?.detail;
            if (d?.error === "watchlist_cap_reached") {
                toast.error(`Watchlist cap reached (${d.cap}) — upgrade plan to add more`);
            } else {
                toast.error("Failed to add");
            }
        } finally {
            setSaving(false);
        }
    };

    const remove = async (id) => {
        try {
            await api.delete(`/watchlist/${id}`);
            setItems((x) => x.filter((i) => i.id !== id));
            toast.success("Removed");
        } catch {
            toast.error("Failed");
        }
    };

    return (
        <div className="px-4 lg:px-6 py-6" data-testid="watchlist-page">
            <div className="mb-6">
                <div className="font-mono text-[10px] tracking-[0.3em] uppercase text-neutral-500 mb-1">// Saved Triggers</div>
                <h1 className="font-heading font-black text-3xl lg:text-5xl tracking-tighter uppercase">
                    Watch<span className="text-neon">list</span>
                </h1>
                <p className="text-sm text-neutral-400 mt-2 max-w-xl">
                    Set target prices per card. Sniper Alerts scan eBay every ~45s and flag hits in the right panel.
                </p>
            </div>

            {/* Add form */}
            <form
                onSubmit={add}
                className="bg-[#141414] border border-white/10 p-4 mb-6 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                data-testid="watch-form"
            >
                <div className="md:col-span-4">
                    <label className="font-mono text-[10px] tracking-[0.25em] uppercase text-neutral-500 block mb-1">
                        Query
                    </label>
                    <input
                        data-testid="watch-query-input"
                        value={form.query}
                        onChange={(e) => setForm((f) => ({ ...f, query: e.target.value }))}
                        placeholder="e.g. Michael Jordan 1986 Fleer"
                        className="w-full bg-[#0A0A0A] border border-white/15 px-3 py-2 text-sm focus:border-neon/50 outline-none"
                    />
                </div>
                <div className="md:col-span-2">
                    <label className="font-mono text-[10px] tracking-[0.25em] uppercase text-neutral-500 block mb-1">Grade</label>
                    <select
                        data-testid="watch-grade-select"
                        value={form.grade}
                        onChange={(e) => setForm((f) => ({ ...f, grade: e.target.value }))}
                        className="w-full bg-[#0A0A0A] border border-white/15 px-3 py-2 text-sm focus:border-neon/50 outline-none"
                    >
                        {GRADES.map((g) => (<option key={g} value={g}>{g}</option>))}
                    </select>
                </div>
                <div className="md:col-span-2">
                    <label className="font-mono text-[10px] tracking-[0.25em] uppercase text-neutral-500 block mb-1">Max $</label>
                    <input
                        data-testid="watch-max-input"
                        type="number"
                        value={form.max_price}
                        onChange={(e) => setForm((f) => ({ ...f, max_price: e.target.value }))}
                        className="w-full bg-[#0A0A0A] border border-white/15 px-3 py-2 text-sm focus:border-neon/50 outline-none font-mono"
                    />
                </div>
                <div className="md:col-span-3">
                    <label className="font-mono text-[10px] tracking-[0.25em] uppercase text-neutral-500 block mb-1">Note</label>
                    <input
                        data-testid="watch-note-input"
                        value={form.note}
                        onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                        className="w-full bg-[#0A0A0A] border border-white/15 px-3 py-2 text-sm focus:border-neon/50 outline-none"
                    />
                </div>
                <button
                    type="submit"
                    data-testid="watch-add-btn"
                    disabled={saving}
                    className="md:col-span-1 flex items-center justify-center gap-1 bg-neon text-black font-bold uppercase tracking-[0.15em] py-2 text-xs hover:bg-neon-dim disabled:opacity-50"
                >
                    <Plus size={14} /> Add
                </button>
            </form>

            {/* List */}
            {loading ? (
                <div className="p-8 text-center text-neutral-500 font-mono text-xs uppercase">Loading…</div>
            ) : items.length === 0 ? (
                <div className="p-12 text-center border border-white/10 bg-[#141414]">
                    <Eye size={28} className="text-neutral-700 mx-auto mb-4" />
                    <div className="font-heading font-black text-xl uppercase tracking-tight mb-2">No Watches</div>
                    <div className="text-sm text-neutral-400">Add one above to start receiving sniper alerts.</div>
                </div>
            ) : (
                <div className="border border-white/10">
                    <div className="grid grid-cols-12 gap-2 px-4 py-3 border-b border-white/10 bg-[#0A0A0A] font-mono text-[10px] tracking-[0.25em] uppercase text-neutral-500">
                        <div className="col-span-5">Query</div>
                        <div className="col-span-2">Grade</div>
                        <div className="col-span-2">Max $</div>
                        <div className="col-span-2">Added</div>
                        <div className="col-span-1 text-right">—</div>
                    </div>
                    {items.map((it) => (
                        <div
                            key={it.id}
                            data-testid={`watch-row-${it.id}`}
                            className="grid grid-cols-12 gap-2 px-4 py-3 border-b border-white/5 hover:bg-white/5 items-center"
                        >
                            <div className="col-span-5 text-sm truncate">{it.query}</div>
                            <div className="col-span-2 font-mono text-xs text-neutral-300">{it.grade || "Any"}</div>
                            <div className="col-span-2 font-mono text-neon font-bold">
                                {it.max_price ? `$${it.max_price.toFixed(2)}` : "—"}
                            </div>
                            <div className="col-span-2 font-mono text-[10px] text-neutral-500">
                                {new Date(it.created_at).toLocaleDateString()}
                            </div>
                            <div className="col-span-1 text-right">
                                <button
                                    onClick={() => remove(it.id)}
                                    data-testid={`watch-del-${it.id}`}
                                    className="p-1.5 border border-white/10 hover:border-alert/50 hover:text-alert text-neutral-400"
                                >
                                    <Trash2 size={12} />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
