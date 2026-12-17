"use client";

import { useCallback, useEffect, useState } from "react";

type Item = { id: string; name: string; brand_id?: string; brand_code?: string };
type Part = { component_code: string; component_name: string };
type Adjustment = { id: string; scope_type: string; brand_id: string | null; model_id: string | null; component_code: string | null; amount_type: string; amount_value: number; active: boolean };
type Data = { fees: { handling_fee_inr: number; pickup_fee_inr: number; return_fee_inr: number }; brands: Item[]; models: Item[]; components: Part[]; adjustments: Adjustment[] };
const empty: Data = { fees: { handling_fee_inr: 0, pickup_fee_inr: 0, return_fee_inr: 0 }, brands: [], models: [], components: [], adjustments: [] };

export function AdminPricingCustomize() {
  const [data, setData] = useState<Data>(empty);
  const [fees, setFees] = useState(empty.fees);
  const [scope, setScope] = useState("all");
  const [brand, setBrand] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [component, setComponent] = useState("");
  const [amountType, setAmountType] = useState("fixed");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const response = await fetch("/api/v1/admin/pricing/customize", { cache: "no-store" });
    const body = await response.json() as { data?: Data; error?: string };
    if (!response.ok || !body.data) throw new Error(body.error || "Could not load pricing controls.");
    setData(body.data); setFees(body.data.fees);
  }, []);
  useEffect(() => { void load().catch((cause) => setError(cause instanceof Error ? cause.message : "Could not load pricing controls.")); }, [load]);
  async function save(payload: Record<string, unknown>) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/v1/admin/pricing/customize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error || "Could not save pricing.");
      await load(); setNotice("Pricing saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save pricing."); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/v1/admin/pricing/customize?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error || "Could not remove price change.");
      await load(); setNotice("Price change removed.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not remove price change."); }
    finally { setBusy(false); }
  }
  const brandModels = data.models.filter((model) => !brand || model.brand_id === brand);
  const target = (row: Adjustment) => row.scope_type === "all" ? "All phones" : row.scope_type === "brand" ? data.brands.find((item) => item.id === row.brand_id)?.name || "Brand" : data.models.find((item) => item.id === row.model_id)?.name || "Phone";
  return <section className="admin-section admin-pricing-customize">
    <header className="admin-page-heading"><div><span className="admin-eyebrow">CUSTOMIZE</span><h2>Price changes</h2><p>Increases apply to the imported repair charge. Service charges are added once per booking.</p></div></header>
    {error && <p role="alert" className="admin-alert">{error}</p>}{notice && <p role="status" className="admin-notice">{notice}</p>}
    <form className="admin-form-card admin-form-grid" onSubmit={(event) => { event.preventDefault(); void save({ kind: "fees", ...fees }); }}>
      <h3 className="wide">Service charges</h3>
      {([["handling_fee_inr", "Handling"], ["pickup_fee_inr", "Pickup"], ["return_fee_inr", "Return delivery"]] as const).map(([key, label]) => <label key={key}>{label} (₹)<input type="number" min="0" max="100000" step="1" value={fees[key]} onChange={(event) => setFees({ ...fees, [key]: Number(event.target.value) })} /></label>)}
      <div className="admin-form-actions"><button className="admin-button admin-button-primary" disabled={busy}>Save charges</button></div>
    </form>
    <form className="admin-form-card admin-form-grid" onSubmit={(event) => { event.preventDefault(); void save({ kind: "adjustment", scope_type: scope, brand_id: brand, model_ids: models, component_code: component, amount_type: amountType, amount_value: Number(amount) }); }}>
      <h3 className="wide">Increase repair prices</h3>
      <label>Apply to<select value={scope} onChange={(event) => { setScope(event.target.value); setModels([]); }}><option value="all">All phones</option><option value="brand">One brand</option><option value="model">Selected phones</option></select></label>
      {scope !== "all" && <label>Brand<select value={brand} onChange={(event) => { setBrand(event.target.value); setModels([]); }} required><option value="">Select brand</option>{data.brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      {scope === "model" && <label className="wide">Phones<select multiple size={8} value={models} onChange={(event) => setModels([...event.target.selectedOptions].map((option) => option.value))} required>{brandModels.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><small>Select several phones with Ctrl or Cmd.</small></label>}
      <label>Repair part<select value={component} onChange={(event) => setComponent(event.target.value)}><option value="">All parts</option>{data.components.map((item) => <option key={item.component_code} value={item.component_code}>{item.component_name}</option>)}</select></label>
      <label>Increase by<select value={amountType} onChange={(event) => setAmountType(event.target.value)}><option value="fixed">Amount (₹)</option><option value="percent">Percent (%)</option></select></label>
      <label>Value<input type="number" min="0.01" max={amountType === "percent" ? 100 : 100000} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required /></label>
      <div className="admin-form-actions"><button className="admin-button admin-button-primary" disabled={busy}>Save increase</button></div>
    </form>
    <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Phones</th><th>Repair part</th><th>Increase</th><th /></tr></thead><tbody>
      {data.adjustments.map((row) => <tr key={row.id}><td>{target(row)}</td><td>{data.components.find((item) => item.component_code === row.component_code)?.component_name || "All parts"}</td><td>{row.amount_type === "percent" ? `${row.amount_value}%` : `₹${Number(row.amount_value).toLocaleString("en-IN")}`}</td><td><button className="admin-button admin-button-subtle" disabled={busy} onClick={() => void remove(row.id)}>Remove</button></td></tr>)}
      {!data.adjustments.length && <tr><td colSpan={4} className="admin-empty">No price increases added.</td></tr>}
    </tbody></table></div>
  </section>;
}
