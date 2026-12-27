"use client";

import type { SalesAction } from "@/lib/sales-action";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { useState } from "react";
import { dueLabel, ReminderActions, useReminders } from "@/components/app/reminders";
import { FilterPill } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import { reminderGroup, reminderHref } from "@/lib/follow-ups";

const filters = ["All", "Overdue", "Today", "Upcoming"] as const;
const pageSize = 3;

export function Scheduled({ actions }: { actions: Record<string, SalesAction | null> }) {
  const { rows, now, failed, compose } = useReminders();
  const [filter, setFilter] = useState<typeof filters[number]>("All");
  const [offset, setOffset] = useState(0);
  if (failed) return <p className="text-detail text-danger" role="alert">Couldn’t refresh scheduled follow-ups. Reconnect to try again.</p>;
  if (!rows.length) return null;
  const counts = filters.map(key => key === "All" ? rows.length : rows.filter(row => reminderGroup(row.due_at,now) === key).length);
  const active = counts[filters.indexOf(filter)] ? filter : "All";
  const matching = rows.filter(row => active === "All" || reminderGroup(row.due_at,now) === active);
  const start = matching.length > offset ? offset : 0;
  return <Card id="scheduled" className="min-w-0 scroll-mt-4">
    <header className="flex flex-wrap items-center justify-between gap-3 p-(--vizora-card-padding)">
      <CardTitle>Scheduled follow-ups</CardTitle>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter scheduled follow-ups">
        {filters.map((label,index) => counts[index] > 0 && <FilterPill key={label} active={active === label}
          onClick={() => {setOffset(0); setFilter(label);}}>{label} {counts[index]}</FilterPill>)}
      </div>
    </header>
    <ul>
      {matching.slice(start,start + pageSize).map(row => {
        const group = reminderGroup(row.due_at, now);
        return <li key={row.id} className="flex flex-wrap items-center gap-3 border-t border-hairline px-(--vizora-card-padding) py-3">
          <Link href={reminderHref(row)} className="flex min-w-0 flex-1 basis-96 flex-wrap items-center gap-3 rounded-control [overflow-wrap:anywhere] hover:underline">
            <span className="grid min-w-0 flex-1 basis-36 gap-1">
              <strong className="text-reading">{row.sessions.customer_name || row.sessions.title}</strong>
              <span className="text-caption text-body">{[row.sessions.customer_name && row.sessions.title,row.sessions.assigned_salesperson].filter(Boolean).join(" · ")}</span>
            </span>
            <span className="grid min-w-0 flex-1 basis-52 gap-1">
              <span className={group === "Overdue" ? "text-detail font-semibold text-danger" : "text-detail font-medium"}>
                {group} · <time dateTime={row.due_at}>{dueLabel(row)}</time>
              </span>
              <span className="line-clamp-2 text-caption text-body">{row.note || "Open customer session"}</span>
            </span>
          </Link>
          <Button variant="outline" size="chip" onClick={() => compose({ ...row.sessions, id: row.session_id, action: actions[row.session_id] })}>
            WhatsApp
          </Button>
          <ReminderActions row={row} />
        </li>;
      })}
    </ul>
    <Pagination label="Scheduled follow-ups" total={matching.length} pageSize={pageSize} offset={start} onPageChange={setOffset}
      className="border-t border-hairline px-(--vizora-card-padding) py-3" />
  </Card>;
}
