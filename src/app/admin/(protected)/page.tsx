import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth/staff";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const { role } = await requireStaff(["admin", "super_admin", "repair_admin", "support_agent", "provider_staff"]);
  if (role === "provider_staff") redirect("/admin/requests");
  let requests: { count: number | null } = { count: null };
  let open: { count: number | null } = { count: null };
  let customers: { count: number | null } = { count: null };
  let prices: { count: number | null } = { count: null };
  let recent: { data: Array<{ id: string; request_code: string; status: string; customer: { full_name: string } | { full_name: string }[] | null }> | null } = { data: null };
  let databaseReady = true;
  let failures: unknown[] = [];
  try {
    const db = createSupabaseServerClient();
    const results = await Promise.all([
      db.from("service_requests").select("id", { count: "exact", head: true }).eq("request_type", "repair"),
      db.from("service_requests").select("id", { count: "exact", head: true }).eq("request_type", "repair").not("status", "in", "(completed,cancelled,rejected)"),
      db.from("customers").select("id", { count: "exact", head: true }),
      db.from("repair_price_rules").select("id", { count: "exact", head: true }).eq("status", 1).not("customer_price_inr", "is", null),
      db.from("service_requests").select("id,request_code,status,created_at,customer:customers!inner(full_name)").eq("request_type", "repair").order("created_at", { ascending: false }).limit(7),
    ]);
    [requests, open, customers, prices, recent] = results;
    failures = results.map((result) => result.error).filter(Boolean);
  } catch {
    // Local UI work can proceed without Supabase credentials; data and mutations remain unavailable.
    databaseReady = false;
  }
  return <main className="admin-dashboard">
    <header className="admin-dashboard-heading"><div><p className="eyebrow">REPAIR OPERATIONS</p><h1>Repair desk</h1><p>Review incoming phone repairs, quotes, and customer details.</p></div><span className="admin-badge">{role.replaceAll("_", " ")}</span></header>
    {(!databaseReady || failures.length > 0) && <p className="admin-feedback error">{databaseReady ? "Some repair totals are unavailable. Check the database connection and repair tables." : "Local preview mode: connect Supabase in .env.local to load or change live records."}</p>}
    <section className="admin-stat-grid" aria-label="Repair summary">
      <article className="admin-stat-card"><small>Total repair requests</small><strong>{requests.count ?? "—"}</strong><span>Saved from the website</span></article>
      <article className="admin-stat-card"><small>Needs attention</small><strong>{open.count ?? "—"}</strong><span>Not yet closed</span></article>
      <article className="admin-stat-card"><small>Customer records</small><strong>{customers.count ?? "—"}</strong><span>Shared customer details</span></article>
      <article className="admin-stat-card"><small>Active workbook charges</small><strong>{prices.count ?? "—"}</strong><span>Imported repair price rules</span></article>
    </section>
    <div className="admin-dashboard-grid">
      <section className="admin-dashboard-panel"><header><h2>Latest repair requests</h2><Link href="/admin/requests">View all requests</Link></header>
        {recent.data?.length ? <div className="admin-recent-requests">{recent.data.map((row) => { const customer = row.customer; const person = Array.isArray(customer) ? customer[0] : customer; return <Link key={row.id} href={`/admin/requests?q=${row.request_code}`}><strong>{row.request_code}</strong><span>{person?.full_name || "Customer"}</span><small>{row.status.replaceAll("_", " ")}</small></Link>; })}</div> : <p className="admin-empty">{!databaseReady || failures.length ? "Repair request data is unavailable." : "No repair requests yet."}</p>}
      </section>
      <section className="admin-dashboard-panel"><header><h2>Repair tools</h2><Link href="/admin/imports">Open workbook imports</Link></header><div className="admin-shortcuts">{[["Review requests", "/admin/requests"], ["Check repair charges", "/admin/pricing"], ["Look up a customer", "/admin/customers"], ["Manage pickup coverage", "/admin/locations"], ["Manage repair providers", "/admin/providers"], ["Import repair workbook", "/admin/imports"]].map(([label, href]) => <Link href={href} key={href}>{label}</Link>)}</div></section>
    </div>
  </main>;
}
