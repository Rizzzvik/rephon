import Link from "next/link";

function RepairMark() {
  return <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18.7 7.1a7.2 7.2 0 0 0 7.8 9.5L14.2 28.8a3.3 3.3 0 0 1-4.7-4.7l12.2-12.2a7.2 7.2 0 0 0-9.5-7.8l4.4 4.4-.9 4.1-4.1.9-4.4-4.4a7.2 7.2 0 0 0 9.5 9.5" /></svg>;
}

function DoorstepRepairIllustration() {
  return <div className="doorstep-illustration doorstep-steps" aria-label="Four steps: book a repair, collection, workshop repair, and return">
    <svg className="doorstep-route-line" viewBox="0 0 1200 230" fill="none" aria-hidden="true"><path d="M150 112h900" stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 7"/><circle cx="150" cy="112" r="4" fill="currentColor"/><circle cx="450" cy="112" r="4" fill="currentColor"/><circle cx="750" cy="112" r="4" fill="currentColor"/><circle cx="1050" cy="112" r="4" fill="currentColor"/></svg>
    <div className="doorstep-stage">
      <span className="doorstep-stage-icon"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 7h26a5 5 0 0 1 5 5v40a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5V12a5 5 0 0 1 5-5Z"/><path d="M25 13h14M29 50h6"/><path d="M8 33h8m-4-4 4 4-4 4"/></svg></span>
      <span className="doorstep-stage-number">01</span><h3>Book your service</h3>
    </div>
    <div className="doorstep-stage">
      <span className="doorstep-stage-icon"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 7h26a5 5 0 0 1 5 5v40a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5V12a5 5 0 0 1 5-5Z"/><path d="M25 13h14M29 50h6"/><path d="M8 33h8m-4-4 4 4-4 4"/></svg></span>
      <span className="doorstep-stage-number">02</span><h3>We collect it</h3>
    </div>
    <div className="doorstep-stage">
      <span className="doorstep-stage-icon"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m36 10 7-7 11 11-7 7"/><path d="m34 12 18 18M14 50l25-25m-4-7a14 14 0 0 0 17 18L31 55a7 7 0 0 1-10-10l21-21a14 14 0 0 0-18-17l8 8-2 7-7 2-8-8a14 14 0 0 0 15 18"/></svg></span>
      <span className="doorstep-stage-number">03</span><h3>Workshop repair</h3>
    </div>
    <div className="doorstep-stage">
      <span className="doorstep-stage-icon"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 7h26a5 5 0 0 1 5 5v40a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5V12a5 5 0 0 1 5-5Z"/><path d="M25 13h14M29 50h6"/><path d="M49 33h8m-4-4 4 4-4 4"/></svg></span>
      <span className="doorstep-stage-number">04</span><h3>We return it</h3>
    </div>
  </div>;
}

export default function HomePage() {
  return <main className="repair-home">
    <section className="repair-home-hero" aria-labelledby="repair-home-title">
      <p className="repair-home-kicker">INSTANT SERVICE · DOOR-TO-DOOR REPAIR</p>
      <h1 id="repair-home-title">Instant phone repair.<br /><span>We’ll handle the rest.</span></h1>
      <Link className="repair-home-capsule" href="/repair"><RepairMark /><span>Repair your phone</span></Link>
    </section>

    <section className="doorstep-explainer" id="doorstep-repair" aria-labelledby="doorstep-explainer-title">
      <div className="doorstep-explainer-heading"><p className="repair-home-kicker">HOW IT WORKS</p><h2 id="doorstep-explainer-title">Four simple steps.</h2></div>
      <DoorstepRepairIllustration />
    </section>
    <section className="brand-strip" aria-label="Phone brands"><div className="brand-marquee"><div className="brand-marquee-track">{["Apple","Samsung","OnePlus","Xiaomi","Google","Motorola","OPPO","vivo","realme","Apple","Samsung","OnePlus","Xiaomi","Google","Motorola","OPPO","vivo","realme"].map((name,index)=><span key={`${name}-${index}`}>{name}</span>)}</div></div></section>
    <section className="request-clarity" aria-labelledby="request-clarity-title">
      <div className="request-clarity-copy"><p className="repair-home-kicker">YOUR REPAIR REQUEST</p><h2 id="request-clarity-title">One request, ready to review.</h2><p>Keep the essentials together: your phone, the issue, and where to collect it.</p></div>
      <div className="request-summary-graphic" aria-label="Repair request includes phone, issue, and collection details">
        <div className="request-summary-top"><span>REPAIR REQUEST</span><span>03 DETAILS</span></div>
        <div className="request-summary-row"><span>01</span><strong>Your phone</strong><b>Brand · model · variant</b></div>
        <div className="request-summary-row"><span>02</span><strong>Repair issue</strong><b>What needs attention</b></div>
        <div className="request-summary-row"><span>03</span><strong>Collection</strong><b>Your address and contact</b></div>
        <div className="request-summary-bottom"><span>Phone</span><span>Issue</span><span>Collection</span></div>
      </div>
    </section>
    <section className="repair-pricing-note" aria-labelledby="pricing-note-title">
      <div><p className="repair-home-kicker">REPAIR PRICING</p><h2 id="pricing-note-title">Pricing from the catalogue.</h2><p>When there’s a matching repair price, you’ll see it before submitting. If not, our team will contact you with a quote.</p></div>
      <div className="pricing-path" aria-label="How repair prices are shown"><article><span>CATALOGUE MATCH</span><strong>Listed price</strong><small>Shown before you submit</small></article><i aria-hidden="true">→</i><article><span>NO MATCH</span><strong>Quote first</strong><small>Confirmed by our team</small></article></div>
    </section>
  </main>;
}
