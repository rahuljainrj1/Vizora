"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { WorkspaceEstimateItem } from "@/lib/estimates/service";

const filters = ["All", "Draft", "Sent", "Accepted"] as const;
const currency = (amount: string, code: string) => new Intl.NumberFormat("en-IN", { style: "currency", currency: code, maximumFractionDigits: 2 }).format(Number(amount));
const statusName = (status: string) => status === "shared" ? "Sent" : status[0].toUpperCase() + status.slice(1);

export function EstimatesDashboard({ estimates }: { estimates: WorkspaceEstimateItem[] }) {
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const rows = useMemo(() => estimates.filter(estimate => filter === "All"
    || (filter === "Sent" ? estimate.status === "shared" : estimate.status === filter.toLowerCase())), [estimates, filter]);

  return (
    <div className="mx-auto grid w-full max-w-[100rem] gap-4 px-4 py-6 md:px-7 lg:gap-5 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">Sales &amp; catalogue</p><h1 className="text-xl font-semibold tracking-tight">Estimates</h1><p className="mt-1 text-sm text-muted">Versioned quotes linked to customer sessions.</p></div>
        <Button asChild variant="outline"><Link href="/sessions">Open customer sessions <ArrowUpRight size={14} aria-hidden="true" /></Link></Button>
      </header>
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline p-4 sm:px-5 sm:py-3">
          <CardTitle className="text-sm">Estimate history <span className="ml-1 text-xs font-normal text-muted">{estimates.length}</span></CardTitle>
          <div className="flex flex-wrap gap-1 rounded-full bg-surface-elevated p-1" aria-label="Filter estimates">
            {filters.map(item => <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)} className={`min-h-8 rounded-full px-3 text-xs font-medium ${filter === item ? "bg-ink text-white" : "text-muted hover:text-ink"}`}>{item}</button>)}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead className="bg-surface-card text-[10px] font-semibold uppercase tracking-[0.1em] text-muted"><tr>{["Estimate #", "Customer & session", "Version", "Total", "Status", "Updated", ""].map(title => <th key={title} scope="col" className="px-4 py-3 sm:px-5">{title}</th>)}</tr></thead>
              <tbody className="divide-y divide-hairline">
                {rows.map(estimate => <tr key={estimate.id} className="hover:bg-surface-card">
                  <td className="px-4 py-3.5 font-semibold tabular-nums sm:px-5">EST-{estimate.estimate_number}</td>
                  <td className="px-4 py-3.5"><Link className="block font-semibold text-ink hover:underline" href={`/sessions?status=all&session=${estimate.session_id}`}>{estimate.customer_name || estimate.session_title}</Link>{estimate.customer_name && <span className="mt-0.5 block text-[11px] text-muted">{estimate.session_title}</span>}</td>
                  <td className="px-4 py-3.5 tabular-nums">v{estimate.revision}</td>
                  <td className="px-4 py-3.5 font-semibold tabular-nums">{estimate.grand_total === null ? "—" : currency(estimate.grand_total, estimate.currency)}</td>
                  <td className="px-4 py-3.5"><Badge variant={estimate.status === "accepted" ? "success" : estimate.status === "rejected" || estimate.status === "expired" ? "danger" : "outline"}>{statusName(estimate.status)}</Badge></td>
                  <td className="px-4 py-3.5 text-muted"><time dateTime={estimate.updated_at}>{new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(estimate.updated_at))}</time></td>
                  <td className="px-4 py-3.5"><Button asChild size="sm" variant="ghost"><Link href={`/sessions/${estimate.session_id}/estimates/${estimate.id}`}>Open</Link></Button></td>
                </tr>)}
                {!rows.length && <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-muted">{estimates.length ? "No estimates in this status." : "No estimates yet. Create an estimate from a customer session."}</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
