"use client";

import { useCallback, useEffect, useState } from "react";

type Variant = {
  id: string;
  device_code: string;
  variant_code: string | null;
  storage_gb: number | null;
  ram_gb: number | null;
  color: string | null;
  status: number;
  repair_enabled: boolean;
  model: {
    name: string;
    model_code: string | null;
    device_type: string;
    verification_status: string;
    brand: { name: string; brand_code: string | null };
  } | Array<{
    name: string;
    model_code: string | null;
    device_type: string;
    verification_status: string;
    brand: { name: string; brand_code: string | null };
  }>;
};

export function AdminCatalogueManager() {
  const [rows, setRows] = useState<Variant[]>([]);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch(`/api/v1/admin/catalogue?q=${encodeURIComponent(query)}`, { cache: "no-store" });
      const body = await response.json() as { data?: Variant[]; error?: string };
      if (!response.ok) throw new Error(body.error || "Could not load device master.");
      setRows(body.data ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load catalogue.");
    }
  }, [query]);

  useEffect(() => { void load(); }, [load]);

  async function update(row: Variant, values: { repairEnabled?: boolean; status?: number }) {
    setBusy(row.id);
    setError("");
    try {
      const response = await fetch("/api/v1/admin/catalogue", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: row.id, ...values }),
      });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error || "Could not update device.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update device.");
    } finally {
      setBusy("");
    }
  }

  return <section className="admin-section">
    <header className="admin-page-heading">
      <div><span className="admin-eyebrow">DEVICE MASTER</span><h1>Repair catalogue</h1><p>Choose which imported phone variants customers can select for repair.</p></div>
      <a className="admin-button admin-button-primary" href="/admin/imports">Import workbook</a>
    </header>
    <form className="admin-toolbar" onSubmit={(event) => { event.preventDefault(); setQuery(q.trim()); }}>
      <label className="admin-search">Search device code or colour<input value={q} onChange={(event) => setQ(event.target.value)} placeholder="Seven-digit code or colour" /></label>
      <button className="admin-button admin-button-primary">Search</button>
    </form>
    {error && <p className="admin-alert" role="alert">{error}</p>}
    <div className="admin-table-wrap"><table className="admin-table">
      <thead><tr><th>Phone</th><th>Device code</th><th>Storage / RAM</th><th>Catalogue state</th><th>Repair availability</th></tr></thead>
      <tbody>{rows.map((row) => {
        const model = Array.isArray(row.model) ? row.model[0] : row.model;
        return <tr key={row.id}>
          <td><strong>{model?.brand?.name} {model?.name}</strong><small>{row.color || "Colour not set"} · {model?.device_type}</small></td>
          <td>{row.device_code}<small>{model?.brand?.brand_code || "Brand code missing"} · {model?.model_code || "Model code missing"} · {row.variant_code || "Variant code missing"}</small></td>
          <td>{row.storage_gb ?? "—"} GB{row.ram_gb ? ` / ${row.ram_gb} GB RAM` : ""}</td>
          <td><span className={`admin-status ${row.status === 1 ? "active" : "inactive"}`}>{row.status === 1 ? model?.verification_status || "Active" : "Inactive"}</span></td>
          <td><label><input type="checkbox" checked={row.repair_enabled} disabled={busy === row.id || row.status !== 1} onChange={(event) => void update(row, { repairEnabled: event.target.checked })} /> Available for repair</label>{row.status !== 1 && <small>Activate this variant before listing it for repair.</small>}</td>
        </tr>;
      })}{rows.length === 0 && <tr><td colSpan={5} className="admin-empty">No phone variants match this search. Imported phone data will appear here.</td></tr>}</tbody>
    </table></div>
    <p className="admin-footnote">This list controls repair choices only. A customer price appears only when an imported repair charge matches the phone variant and issue.</p>
  </section>;
}
