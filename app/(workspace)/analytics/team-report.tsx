"use client";

import Link from "next/link";
import { useState } from "react";
import type { OwnerMetric, teamPerformance } from "@/lib/owner-metrics";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";

function Customers({ rows, label }: {rows: OwnerMetric["rows"]; label: string}) {
  const [offset, setOffset] = useState(0);
  const start = offset < rows.length ? offset : 0;
  return <div className="bg-surface-card px-(--vizora-card-padding)">
    {rows.slice(start, start + 5).map(row => <Link key={row.id} href={row.href}
      className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline py-3 text-detail hover:underline">
      <span className="grid min-w-0 gap-1 [overflow-wrap:anywhere]"><strong>{row.customer}</strong>
        <span className="text-caption text-body">{row.detail}</span></span>
      <span className="text-caption font-medium">{row.action} →</span>
    </Link>)}
    <Pagination label={label} offset={start} pageSize={5} total={rows.length} onPageChange={setOffset} className="py-2" />
  </div>;
}

export function TeamReport({ report, days, unavailable }: {
  report: ReturnType<typeof teamPerformance>; days: number; unavailable: boolean;
}) {
  return <div className="grid min-w-0 items-start gap-4 desktop:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
    <Card className="min-w-0">
      <CardHeader className="p-(--vizora-card-padding)">
        <CardTitle>Sales by salesperson</CardTitle>
        <p className="text-caption text-body">Closed in the last {days} days by current assignee · Overdue now</p>
        {unavailable && <p role="alert" className="text-caption text-danger">Overdue reminders unavailable. Refresh to retry.</p>}
      </CardHeader>
      {!report.team.length && <p className="px-(--vizora-card-padding) pb-4 text-detail">No recorded sales outcomes{unavailable ? "." : " or overdue reminders."}</p>}
      {report.team.map(person => <details key={person.name} className="border-t border-hairline">
        <summary className="cursor-pointer px-(--vizora-card-padding) py-3 text-detail hover:bg-surface-card">
          <strong className="[overflow-wrap:anywhere]">{person.name}</strong>
          {!!person.overdue && <span className="ml-2 font-medium text-danger">{person.overdue} overdue</span>}
          <span className="mt-1 flex flex-wrap justify-between gap-x-3 gap-y-1 tabular-nums">
            <span className="text-caption text-body">{person.won} won · {person.lost} lost · {person.rate === "—" ? "No decisions" : person.rate + " win rate"}</span>
            {person.won !== "0" && <span className="font-medium [overflow-wrap:anywhere]">{person.value} booked</span>}
          </span>
        </summary>
        <Customers rows={person.rows} label={person.name} />
      </details>)}
    </Card>
    <Card className="min-w-0">
      <CardHeader className="p-(--vizora-card-padding)">
        <CardTitle>Why sales were lost</CardTitle>
        <p className="text-caption text-body">{report.totalLost ? report.totalLost + " lost" : "No losses recorded"} · Last {days} days</p>
      </CardHeader>
      {report.reasons.map(reason => <details key={reason.name} className="border-t border-hairline">
        <summary className="cursor-pointer px-(--vizora-card-padding) py-3 text-detail hover:bg-surface-card">
          {reason.name} <strong className="float-right tabular-nums">{reason.rows.length} · {Math.round(100 * reason.rows.length / report.totalLost)}%</strong>
        </summary>
        <Customers rows={reason.rows} label={reason.name} />
      </details>)}
    </Card>
  </div>;
}
