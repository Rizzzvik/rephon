import Link from "next/link";
import { brandSettings } from "@/lib/brand-settings";
import { WhatsAppLink } from "@/components/whatsapp-link";

const columns = [
  { title: "Repair", links: [{ label: "Book a phone repair", href: "/repair" }, { label: "How doorstep repair works", href: "/#doorstep-repair" }] },
  { title: "Company", links: [{ label: "Home", href: "/" }, { label: "How it works", href: "/#doorstep-repair" }] },
  { title: "Support", links: [{ label: "Call the repair team", href: "tel:+919315334243" }] },
];

export function SiteFooter() {
  return (
    <footer className="global-footer">
      <div className="global-footer-inner">
        <section className="footer-about" aria-labelledby="footer-brand">
          <Link className="footer-brand" href="/" id="footer-brand"><span className="footer-brand-mark">{brandSettings.mark}</span><span>{brandSettings.name}</span></Link>
          <p>Phone repair from collection to return.</p>
          <div className="footer-location"><strong>Repair support</strong><span>Speak with our team about your phone and pickup area.</span><a href={`tel:${brandSettings.supportPhone.replace(/[^+\d]/g, "")}`}>{brandSettings.supportPhone}</a><WhatsAppLink label="Message us on WhatsApp" message="Hi REPHON 24X7, I need help with a phone repair." /></div>
        </section>
        {columns.map((column) => <nav className="footer-column" aria-label={column.title} key={column.title}>
          <h2>{column.title}</h2>
          {column.links.map((link) => <Link href={link.href} key={link.label}>{link.label}</Link>)}
        </nav>)}
      </div>
      <div className="footer-bottom"><span>© 2026 {brandSettings.name}. All rights reserved.</span><span>Door-to-door phone repair.</span></div>
    </footer>
  );
}

