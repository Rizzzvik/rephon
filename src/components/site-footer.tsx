import Link from "next/link";
import { brandSettings } from "@/lib/brand-settings";

const columns = [
  { title: "Repair", links: [{ label: "Book a phone repair", href: "/repair" }, { label: "How doorstep repair works", href: "/#doorstep-repair" }] },
  { title: "Company", links: [{ label: "Home", href: "/" }, { label: "How it works", href: "/#doorstep-repair" }] },
];

export function SiteFooter() {
  return (
    <footer className="global-footer">
      <div className="global-footer-inner">
        <section className="footer-about" aria-labelledby="footer-brand">
          <Link className="footer-brand" href="/" id="footer-brand"><span className="footer-brand-mark">{brandSettings.mark}</span><span>{brandSettings.name}</span></Link>
          <p>Phone repair at your doorstep.</p>
          <div className="footer-location"><a href={`mailto:${brandSettings.supportEmail}`}>Email — {brandSettings.supportEmail}</a></div>
        </section>
        {columns.map((column) => <nav className="footer-column" aria-label={column.title} key={column.title}>
          <h2>{column.title}</h2>
          {column.links.map((link) => <Link href={link.href} key={link.label}>{link.label}</Link>)}
        </nav>)}
      </div>
      <div className="footer-bottom"><span>© 2026 {brandSettings.name}. All rights reserved.</span><span>Doorstep phone repair.</span></div>
    </footer>
  );
}

