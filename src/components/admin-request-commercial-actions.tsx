"use client";

import { useState } from "react";

export function AdminRequestCommercialActions({ repairId }: { repairId: string }) {
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestManualQuote() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/v1/repair/requests/${repairId}/quotes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ manualQuote: true }) });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error || "Could not mark this request for a manual quote.");
      setNotice("Manual quote required");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the repair quote.");
    } finally { setBusy(false); }
  }

  return <div className="admin-commercial-actions"><div><strong>Repair quotation</strong><p>Use an exact workbook match or mark the missing charge for a manual quote.</p><button className="admin-button admin-button-subtle" disabled={busy} onClick={() => void requestManualQuote()}>{busy ? "Saving…" : "Mark quote required"}</button></div>{(error || notice) && <p className={error ? "admin-alert" : "admin-notice"} role={error ? "alert" : "status"}>{error || notice}</p>}</div>;
}
