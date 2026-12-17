"use client";

import Link from "next/link";
import { brandSettings } from "@/lib/brand-settings";
import { CustomerAuthButton } from "@/components/customer-auth";

export function SiteHeader() {
  return (
    <header className="site-header">
      <Link className="brand brand-wordmark" href="/" aria-label={`${brandSettings.name} home`}>{brandSettings.name}</Link>
      <div className="header-actions"><Link className="nav-quick-link" href="/repair">Repair your phone</Link><CustomerAuthButton /></div>
    </header>
  );
}
