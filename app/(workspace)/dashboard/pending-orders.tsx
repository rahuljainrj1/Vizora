"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { useReminders } from "@/components/app/reminders";
import { SaleForm } from "@/components/sessions/session-sale";
import { Button, FilterPill } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import type { pendingOrders, pendingRevisions } from "@/lib/owner-metrics";

type Report = ReturnType<typeof pendingOrders>;
const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

type Requests = ReturnType<typeof pendingRevisions>["rows"];

export function PendingOrders({ report: {rows, value}, revisions, vendorId }: {
  report: Report; revisions: Requests; vendorId: string;
}) {
  const reminders = useReminders();
  const [editing, edit] = useState<Report["rows"][number] | null>(null);
  const [offset, setOffset] = useState(0);
  const [changes, setChanges] = useState(false);
  const showChanges = revisions.length > 0 && (changes || !rows.length);
  const items = showChanges ? revisions : rows;
  const start = offset < items.length ? offset : 0;
  if (!items.length) return null;
  return <Card className="min-w-0">
    <header className="flex flex-wrap items-center justify-between gap-2 p-(--vizora-card-padding) [overflow-wrap:anywhere]">
      <CardTitle>{showChanges ? "Changes awaiting a revised estimate" : "Accepted estimates awaiting an outcome"} · {items.length}</CardTitle>
      {!showChanges && value && <span className="text-detail font-medium tabular-nums">{value} quoted</span>}
      {rows.length > 0 && revisions.length > 0 && <div role="group" aria-label="Estimate responses" className="flex flex-wrap gap-2">
        <FilterPill active={!showChanges} onClick={() => { setChanges(false); setOffset(0); }}>Accepted {rows.length}</FilterPill>
        <FilterPill active={showChanges} onClick={() => { setChanges(true); setOffset(0); }}>Changes requested {revisions.length}</FilterPill>
      </div>}
    </header>
    <ul>
      {items.slice(start,start + 3).map(row => <li key={row.id} className="flex flex-wrap items-center gap-3 border-t border-hairline px-(--vizora-card-padding) py-3">
        <Link href={`/sessions/${row.id}/estimates/${row.estimateId}`} className="flex min-w-0 flex-1 basis-96 flex-wrap items-center gap-3 text-detail [overflow-wrap:anywhere] hover:underline">
          <span className="grid min-w-0 flex-1 basis-36 gap-1">
            <strong>{row.customer_name || row.title}</strong>
            <span className="text-caption text-body">{[row.customer_name && row.title,row.assigned || "Unassigned"].filter(Boolean).join(" · ")}</span>
          </span>
          {"requestedAt" in row ? <span className="grid min-w-0 flex-1 basis-52 gap-1">
            <span className="line-clamp-2">{row.note}</span>
            <span className="text-caption text-body">Rev {row.revision} · Requested <time dateTime={row.requestedAt}>{date.format(new Date(row.requestedAt))}</time></span>
          </span> : <span className="grid min-w-0 flex-1 basis-36 gap-1">
            <strong>{row.label}</strong>
            <span className="text-caption text-body">Accepted <time dateTime={row.acceptedAt}>{date.format(new Date(row.acceptedAt))}</time></span>
          </span>}
        </Link>
        {reminders.enabled && !reminders.failed && <Button variant="ghost" size="icon"
          aria-label={`Schedule follow-up for ${row.customer_name || row.title}`}
          onClick={() => reminders.edit({id: row.id, name: row.customer_name || row.title,
            row: reminders.rows.find(reminder => reminder.session_id === row.id)})}>
          <CalendarClock size={16} aria-hidden />
        </Button>}
        {"requestedAt" in row ? <Button asChild size="sm" variant="outline">
          <Link href={`/sessions/${row.id}/estimates/${row.draftId ?? row.estimateId}${row.draftId ? "" : "#step-share"}`}>
            {row.draftId ? (row.linked ? "Continue revision" : "Review latest draft") : "Revise estimate"}
            <span className="sr-only"> for {row.customer_name || row.title}</span>
          </Link>
        </Button> : <Button size="sm" variant="outline" onClick={() => edit(row)}>Record outcome<span className="sr-only"> for {row.customer_name || row.title}</span></Button>}
      </li>)}
    </ul>
    <Pagination label="Estimate responses" total={items.length} pageSize={3} offset={start} onPageChange={setOffset} className="p-(--vizora-card-padding)" />
    {editing && <SaleForm session={{...editing, vendor_id:vendorId}} accepted={editing.accepted} close={() => edit(null)} />}
  </Card>;
}
