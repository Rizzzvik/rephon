"use client";

import { useCallback, useEffect, useState } from "react";

type PriceRow = {
  id: string;
  rule_key?: string | null;
  issue_code?: string | null;
  component_code?: string | null;
  component_name?: string | null;
  device_code?: string | null;
  customer_price_inr?: number | null;
  price_inr?: number | null;
  warranty_days?: number | null;
  verified?: boolean;
  is_active?: boolean;
  status?: number;
  verification_status?: string;
  city?: string | null;
  source_workbook?: string;
  source_sheet?: string;
  source_row?: number;
  model?: { name?: string; model_code?: string; brand?: { name?: string } };
  created_at: string;
};
type Pricing = { repairRules: PriceRow[]; componentRules: PriceRow[]; workbookPrices: PriceRow[] };
type Api = { data?: Pricing; error?: string; canManage?: boolean };
const emptyPricing: Pricing = { repairRules: [], componentRules: [], workbookPrices: [] };
const tabs = [["repairRules", "Repair charges", "repair"], ["componentRules", "Parts & components", "component"], ["workbookPrices", "Workbook prices", "workbook"]] as const;

export function AdminPricingReview() {
  const [data, setData] = useState<Pricing>(emptyPricing);
  const [tab, setTab] = useState<(typeof tabs)[number][0]>("repairRules");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [canManage, setCanManage] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/v1/admin/pricing", { cache: "no-store" });
      const body = await response.json() as Api;
      if (!response.ok) throw new Error(body.error || "Could not load repair pricing.");
      setData(body.data ?? emptyPricing);
      setCanManage(body.canManage !== false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load repair pricing.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function approve(id: string, kind: string, approved: boolean) {
    setBusy(id);
    setError("");
    try {
      const response = await fetch("/api/v1/admin/pricing", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, kind, approved }) });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error || "Could not update repair pricing.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update repair pricing.");
    } finally { setBusy(""); }
  }

  const selected = tabs.find(([key]) => key === tab)!;
  const rows = data[tab];
  const kind = selected[2];

  return <section className="admin-section">
    <header className="admin-page-heading"><div><span className="admin-eyebrow">REPAIR OPERATIONS</span><h1>Repair pricing</h1><p>{canManage ? "Customer charges come from imported REPHON workbooks. Missing matches stay quote requests." : "View current repair charges for customer enquiries. Price approval is managed centrally."}</p></div></header>
    {error && <p role="alert" className="admin-alert">{error}</p>}
    <nav className="admin-tabs" aria-label="Repair price source">{tabs.map(([key, label]) => <button key={key} className={key === tab ? "active" : ""} onClick={() => setTab(key)}>{label}<span>{data[key].length}</span></button>)}</nav>
    <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Price source</th><th>Device</th><th>Charge</th><th>Warranty / area</th><th>State</th><th /></tr></thead><tbody>
      {rows.map((row) => {
        const active = row.is_active ?? row.status === 1;
        const price = row.customer_price_inr ?? row.price_inr ?? null;
        const title = row.component_name || row.issue_code || row.component_code || row.rule_key || "Repair price";
        return <tr key={row.id}><td><strong>{title}</strong><small>{row.source_workbook ? `${row.source_workbook} · ${row.source_sheet || "source sheet"}${row.source_row ? ` · row ${row.source_row}` : ""}` : "Repair master"}</small></td><td>{row.device_code || `${row.model?.brand?.name || ""} ${row.model?.name || ""}`.trim() || "All matching devices"}<small>{row.issue_code || row.component_code || ""}</small></td><td>{price === null ? "No charge listed" : `₹${Number(price).toLocaleString("en-IN")}`}</td><td>{row.warranty_days ? `${row.warranty_days} days` : "—"}{row.city ? <small>{row.city}</small> : null}</td><td><span className={`admin-status ${active ? "active" : "pending"}`}>{kind === "workbook" ? "Imported workbook row" : active ? "Active workbook row" : row.verification_status || "Inactive"}</span></td><td>{canManage && kind !== "workbook" && <button className="admin-button admin-button-subtle" disabled={busy === row.id} onClick={() => void approve(row.id, kind, !active)}>{busy === row.id ? "Saving…" : active ? "Deactivate" : "Activate"}</button>}</td></tr>;
      })}
      {loading && <tr><td colSpan={6} className="admin-empty">Loading workbook prices…</td></tr>}
      {!loading && rows.length === 0 && <tr><td colSpan={6} className="admin-empty">No records in this repair price source. Import the corresponding workbook to add prices.</td></tr>}
    </tbody></table></div>
    {tab === "workbookPrices" && <p className="admin-footnote">These model and component prices come from the imported repair sheet. A price is used only when one selected repair issue maps to one matching component; missing or ambiguous matches stay quote requests.</p>}
  </section>;
}
