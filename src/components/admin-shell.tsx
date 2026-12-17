"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const links = [
  ["Overview", "/admin"], ["Repair requests", "/admin/requests"], ["Repair pricing", "/admin/pricing"],
  ["Customers", "/admin/customers"], ["Phone catalogue", "/admin/catalogue"], ["Service providers", "/admin/providers"],
  ["Pickup areas", "/admin/locations"], ["Repair workbook imports", "/admin/imports"], ["Admin users", "/admin/users"],
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [staffRole, setStaffRole] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void fetch("/api/v1/admin/me", { cache: "no-store" }).then(async (response) => {
      const result = await response.json() as { role?: string };
      if (active) setStaffRole(response.ok ? result.role ?? "unknown" : "unknown");
    }).catch(() => { if (active) setStaffRole("unknown"); });
    return () => { active = false; };
  }, []);
  if (pathname === "/admin/login") return <>{children}</>;
  const signOut = async () => { await createSupabaseBrowserClient().auth.signOut(); window.location.assign("/admin/login"); };
  const visibleLinks = staffRole === "provider_staff" ? links.filter(([, href]) => ["/admin/requests", "/admin/pricing", "/admin/customers"].includes(href)) : links;
  return <div className="admin-shell"><aside className="admin-sidebar"><Link className="admin-brand" href={staffRole === "provider_staff" ? "/admin/requests" : "/admin"}><span>R</span><b>REPHON 24X7<small>{staffRole === "provider_staff" ? "SHOP WORKSPACE" : "CONTROL PANEL"}</small></b></Link><nav aria-label="Admin control panel">{staffRole ? visibleLinks.map(([label, href])=><Link key={href} href={href} className={pathname===href||href!=="/admin"&&pathname.startsWith(`${href}/`)?"active":""}>{label}</Link>) : <span className="admin-footnote">Loading workspace…</span>}</nav><div className="admin-sidebar-foot"><span>{staffRole === "provider_staff" ? "Assigned shop workspace" : "Protected workspace"}</span><Link href="/">Open customer site</Link><button type="button" onClick={()=>void signOut()}>Sign out</button></div></aside><div className="admin-main">{children}</div></div>;
}
