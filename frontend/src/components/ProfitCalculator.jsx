import { useState } from "react";
import { api } from "@/lib/api";
import { X, Calculator } from "lucide-react";

export default function ProfitCalculator({ onClose }) {
    const [form, setForm] = useState({
        buy_price: "",
        sell_price: "",
        shipping_in: "0",
        shipping_out: "0",
        ebay_fee_pct: "13.25",
        payment_fee_pct: "0",
        grading_cost: "0",
    });
    const [res, setRes] = useState(null);
    const [loading, setLoading] = useState(false);

    const update = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

    const run = async () => {
        setLoading(true);
        try {
            const payload = Object.fromEntries(
                Object.entries(form).map(([k, v]) => [k, parseFloat(v) || 0])
            );
            const r = await api.post("/profit", payload);
            setRes(r.data);
        } catch (e) {
            setRes({ error: "Failed to calculate" });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur flex items-center justify-center p-4" data-testid="profit-calc-modal">
            <div className="bg-[#141414] border border-white/10 w-full max-w-xl">
                <div className="border-b border-white/10 px-5 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Calculator size={16} className="text-neon" />
                        <span className="font-heading font-black uppercase tracking-tight">Profit Calculator</span>
                    </div>
                    <button
                        onClick={onClose}
                        data-testid="profit-calc-close"
                        className="p-1 text-neutral-400 hover:text-alert"
                    >
                        <X size={18} />
                    </button>
                </div>
                <div className="p-5 space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Buy Price $" value={form.buy_price} onChange={update("buy_price")} testid="pc-buy" />
                        <Field label="Sell Price $" value={form.sell_price} onChange={update("sell_price")} testid="pc-sell" />
                        <Field label="Shipping In $" value={form.shipping_in} onChange={update("shipping_in")} testid="pc-ship-in" />
                        <Field label="Shipping Out $" value={form.shipping_out} onChange={update("shipping_out")} testid="pc-ship-out" />
                        <Field label="eBay Fee %" value={form.ebay_fee_pct} onChange={update("ebay_fee_pct")} testid="pc-ebay-fee" />
                        <Field label="Payment Fee %" value={form.payment_fee_pct} onChange={update("payment_fee_pct")} testid="pc-pay-fee" />
                        <Field label="Grading Cost $" value={form.grading_cost} onChange={update("grading_cost")} testid="pc-grade" />
                    </div>
                    <button
                        onClick={run}
                        disabled={loading}
                        data-testid="pc-calc-btn"
                        className="w-full bg-neon text-black font-bold uppercase tracking-[0.15em] py-3 text-xs hover:bg-neon-dim disabled:opacity-50"
                    >
                        {loading ? "Calculating…" : "Calculate"}
                    </button>
                    {res && !res.error && (
                        <div className="grid grid-cols-2 gap-0 border border-white/10" data-testid="pc-result">
                            <Stat label="Cost Basis" value={`$${res.cost_basis.toFixed(2)}`} />
                            <Stat label="Fees" value={`$${res.fees.toFixed(2)}`} divider />
                            <Stat
                                label="Net Profit"
                                value={`$${res.net_profit.toFixed(2)}`}
                                color={res.net_profit >= 0 ? "text-neon" : "text-alert"}
                                top
                            />
                            <Stat
                                label="ROI"
                                value={`${res.roi_pct.toFixed(2)}%`}
                                color={res.roi_pct >= 0 ? "text-neon" : "text-alert"}
                                divider
                                top
                            />
                        </div>
                    )}
                    {res?.error && <div className="text-alert text-sm">{res.error}</div>}
                </div>
            </div>
        </div>
    );
}

function Field({ label, value, onChange, testid }) {
    return (
        <div>
            <label className="font-mono text-[10px] tracking-[0.25em] uppercase text-neutral-500 block mb-1">
                {label}
            </label>
            <input
                data-testid={testid}
                type="number"
                step="0.01"
                value={value}
                onChange={onChange}
                className="w-full bg-[#0A0A0A] border border-white/15 px-3 py-2 font-mono text-sm focus:border-neon/50 outline-none"
            />
        </div>
    );
}

function Stat({ label, value, color, divider, top }) {
    return (
        <div className={`p-4 ${divider ? "border-l border-white/10" : ""} ${top ? "border-t border-white/10" : ""}`}>
            <div className="font-mono text-[10px] tracking-[0.25em] uppercase text-neutral-500 mb-1">{label}</div>
            <div className={`font-heading font-black text-xl ${color || "text-white"}`}>{value}</div>
        </div>
    );
}
