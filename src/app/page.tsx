import Link from "next/link";

function RepairMark() {
  return <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18.7 7.1a7.2 7.2 0 0 0 7.8 9.5L14.2 28.8a3.3 3.3 0 0 1-4.7-4.7l12.2-12.2a7.2 7.2 0 0 0-9.5-7.8l4.4 4.4-.9 4.1-4.1.9-4.4-4.4a7.2 7.2 0 0 0 9.5 9.5" /></svg>;
}

function DoorstepRepairIllustration() {
  return <div className="doorstep-illustration doorstep-steps" aria-label="Two steps: book your service, then we repair your phone at your doorstep">
    <svg className="doorstep-route-line" viewBox="0 0 1200 180" fill="none" aria-hidden="true"><path d="M300 72h600" stroke="currentColor" strokeWidth="1.5" strokeDasharray="5 7"/><circle cx="300" cy="72" r="4" fill="currentColor"/><circle cx="900" cy="72" r="4" fill="currentColor"/></svg>
    <div className="doorstep-stage">
      <span className="doorstep-stage-icon"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 7h26a5 5 0 0 1 5 5v40a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5V12a5 5 0 0 1 5-5Z"/><path d="M25 13h14M29 50h6"/><path d="M8 33h8m-4-4 4 4-4 4"/></svg></span>
      <span className="doorstep-stage-number">01</span><h3>Book your service</h3>
    </div>
    <div className="doorstep-stage">
      <span className="doorstep-stage-icon"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 29 32 11l22 18v25H10V29Z"/><path d="M21 54V34h22v20"/><path d="m30 42 5-5 7 7-5 5"/></svg></span>
      <span className="doorstep-stage-number">02</span><h3>We repair it at your doorstep</h3>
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
      <div className="doorstep-explainer-heading"><p className="repair-home-kicker">HOW IT WORKS</p><h2 id="doorstep-explainer-title">Two simple steps.</h2></div>
      <DoorstepRepairIllustration />
    </section>
    <section className="brand-strip" aria-label="Phone brands"><div className="brand-marquee"><div className="brand-marquee-track">{["Apple","Samsung","OnePlus","Xiaomi","Google","Motorola","OPPO","vivo","realme","Apple","Samsung","OnePlus","Xiaomi","Google","Motorola","OPPO","vivo","realme"].map((name,index)=><span key={`${name}-${index}`}>{name}</span>)}</div></div></section>
  </main>;
}
