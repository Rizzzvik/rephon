"use client";

import { useEffect, useState } from "react";

type Provider = { provider_code: string; business_name: string; city: string | null; area: string | null };
type Row = { id: string; role: string; createdAt: string; email: string; lastSignInAt: string | null; providerCode: string | null };
const roles = ["admin", "super_admin", "sales_admin", "repair_admin", "catalogue_manager", "inventory_manager", "location_manager", "support_agent", "inspector", "provider_staff"];

export function AdminUsers() {
  const [rows, setRows] = useState<Row[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  async function load() {
    try {
      const response = await fetch("/api/v1/admin/users", { cache: "no-store" });
      const body = await response.json() as { data?: Row[]; providers?: Provider[]; error?: string };
      if (!response.ok) throw new Error(body.error || "Could not load users.");
      setRows(body.data ?? []);
      setProviders(body.providers ?? []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load users."); }
  }

  useEffect(() => { void load(); }, []);

  async function save(id: string, role: string, providerCode?: string | null) {
    setBusy(id); setError("");
    try {
      const response = await fetch("/api/v1/admin/users", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, role, providerCode }) });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error || "Could not save access.");
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save access."); }
    finally { setBusy(""); }
  }

  return <section className="admin-section">
    <header className="admin-page-heading"><div><span className="admin-eyebrow">ACCESS CONTROL</span><h1>Admin users</h1><p>Assign roles to authenticated accounts. Shop staff must be linked to one active service provider.</p></div></header>
    {error && <p className="admin-alert" role="alert">{error}</p>}
    <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Account</th><th>Last sign in</th><th>Current role</th><th>Assigned shop</th><th>Access</th></tr></thead><tbody>
      {rows.map((row) => <tr key={row.id}>
        <td><strong>{row.email}</strong><small>{row.id}</small></td>
        <td>{row.lastSignInAt ? new Date(row.lastSignInAt).toLocaleString() : "Not signed in"}</td>
        <td>{row.role.replaceAll("_", " ")}</td>
        <td><select className="admin-cell-input" value={row.providerCode ?? ""} disabled={busy === row.id} aria-label={`Shop assigned to ${row.email}`} onChange={(event) => event.target.value && void save(row.id, "provider_staff", event.target.value)}>
          <option value="">{row.role === "provider_staff" ? "No active shop" : "Not shop staff"}</option>
          {providers.map((provider) => <option key={provider.provider_code} value={provider.provider_code}>{provider.business_name}{provider.area || provider.city ? ` · ${[provider.area, provider.city].filter(Boolean).join(", ")}` : ""}</option>)}
        </select></td>
        <td><select className="admin-cell-input" value={row.role} disabled={busy === row.id} onChange={(event) => void save(row.id, event.target.value, event.target.value === "provider_staff" ? row.providerCode : null)}>{roles.map((role) => <option key={role} value={role}>{role.replaceAll("_", " ")}</option>)}</select></td>
      </tr>)}
      {!rows.length && <tr><td colSpan={5} className="admin-empty">No staff accounts have been assigned yet.</td></tr>}
    </tbody></table></div>
    <p className="admin-footnote">Create a staff account in Supabase Auth first. Assign provider staff to a shop above; they can then access only that shop’s assigned repair requests, related customers, and read-only repair pricing.</p>
  </section>;
}
