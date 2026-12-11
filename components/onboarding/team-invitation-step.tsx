"use client";

import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { workspaceFetch } from "@/lib/client-api";
import type { Invitation } from "@/lib/onboarding/invitations";

const statusLabel = { sending: "Sending", sent: "Sent", failed: "Failed", accepted: "Accepted" };

export function TeamInvitationStep({ vendorId, initialInvitations, onSent }: {
  vendorId: string;
  initialInvitations: Invitation[];
  onSent?: (sent: boolean) => void;
}) {
  const [rows, setRows] = useState(initialInvitations);
  const [addresses, setAddresses] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const emails = [...new Set(addresses.trim().toLowerCase().split(/[\s,]+/).filter(Boolean))];
    if (!emails.length || emails.length > 10 || emails.some(email => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      setError("Enter up to 10 valid email addresses.");
      return;
    }

    setError("");
    setMessage("");
    setBusy(true);
    try {
      const result = await workspaceFetch<{ invitations: Invitation[]; errors: string[] }>(vendorId, "/api/team/invitations", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(emails),
      });
      setRows(result.invitations);
      const sent = result.invitations.filter(row => row.status === "sent" || row.status === "accepted");
      const remaining = emails.filter(email => !sent.some(row => row.email === email));
      setAddresses(remaining.join(", "));
      onSent?.(sent.length > 0);
      if (remaining.length < emails.length) setMessage("Invitation status updated.");
      if (remaining.length) setError(result.errors.join(" ") || "Some invitations are still sending or failed. Check the status below and retry.");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Couldn’t send invitations. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="grid gap-(--vizora-section-gap)">
    <form onSubmit={send} className="grid gap-(--vizora-section-gap)" aria-busy={busy}>
      <div className="grid gap-2">
        <Label htmlFor="invite-addresses">Work email addresses</Label>
        <Textarea id="invite-addresses" value={addresses} onChange={event => setAddresses(event.target.value)}
          aria-describedby="invitation-hint" required disabled={busy} rows={3} placeholder="name@showroom.com" />
        <p id="invitation-hint" className="text-caption text-muted">Use commas or new lines to invite up to 10 people at once.</p>
      </div>
      <div className="grid gap-1 rounded-control border border-hairline bg-surface-card p-4 text-detail">
        <p className="font-semibold">Role · Sales</p>
        <p className="text-body">Sales can browse products from a customer session, manage visits and share selections. Showroom settings, team access and catalogue publishing require an owner.</p>
      </div>
      <Button variant="ink" loading={busy} className="justify-self-start" type="submit">Invite team members</Button>
      {error && <p role="alert" className="text-detail text-danger">{error}</p>}
      {message && <p role="status" className="text-detail text-success">{message}</p>}
    </form>
    {rows.length > 0 && <ul aria-label="Invitation status" className="divide-y divide-hairline rounded-control border border-hairline">
      {rows.map(row => <li key={row.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-detail">
        <span className="min-w-0 wrap-anywhere">{row.email}</span>
        <Badge variant={row.status === "accepted" ? "success" : row.status === "failed" ? "danger" : "default"}>{statusLabel[row.status]}</Badge>
      </li>)}
    </ul>}
  </div>;
}
