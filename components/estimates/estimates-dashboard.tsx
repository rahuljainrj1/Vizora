"use client";

import { Table, TableCell } from "@/components/ui/table";
import { buttonVariants, FilterPill } from "@/components/ui/button";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, FileText } from "lucide-react";
import type { WorkspaceEstimateItem } from "@/lib/estimates/service";
import { cn } from "@/lib/utils";

const btnAccent = buttonVariants({ variant: "warm", size: "compact" });
const btnSecondary = buttonVariants({ variant: "outline", size: "compact" });
const btnChip = buttonVariants({ variant: "chip", size: "chip" });

const filters = [
  { label: "All", match: () => true },
  { label: "Draft", match: (status: string) => status === "draft" },
  { label: "Changes requested", match: (status: string) => status === "changes_requested" },
  { label: "Shared", match: (status: string) => status === "shared" },
  { label: "Accepted", match: (status: string) => status === "accepted" },
  // Previously rejected/expired rows were visible under "All" only.
  { label: "Closed", match: (status: string) => status === "rejected" || status === "expired" },
] as const;

type FilterLabel = (typeof filters)[number]["label"];

const status: Record<string, { label: string; className: string }> = {
  accepted: { label: "Accepted", className: "bg-[var(--status-won-bg)] text-[var(--status-won-ink)]" },
  changes_requested: { label: "Changes requested", className: "bg-[var(--status-sent-bg)] text-[var(--status-sent-ink)]" },
  shared: { label: "Shared", className: "bg-[var(--status-sent-bg)] text-[var(--status-sent-ink)]" },
  draft: { label: "Draft", className: "bg-[var(--status-neutral-bg)] text-[var(--status-neutral-ink)]" },
  rejected: { label: "Rejected", className: "bg-[var(--status-lost-bg)] text-[var(--status-lost-ink)]" },
  expired: { label: "Expired", className: "bg-[var(--status-lost-bg)] text-[var(--status-lost-ink)]" },
};

const statusFallback = (value: string) => ({
  label: value.charAt(0).toUpperCase() + value.slice(1).replaceAll("_", " "),
  className: "bg-[var(--status-neutral-bg)] text-[var(--status-neutral-ink)]",
});

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });

function formatTotal(amount: string | null, code: string) {
  if (amount === null) return "";
  const value = Number(amount);
  if (!Number.isFinite(value)) return amount;
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: code, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${code} ${amount}`; // unknown currency code: keep plain text instead of crashing the table
  }
}

const cell = "border-b border-[var(--border-rule)] px-(--vizora-table-cell-inline) py-(--vizora-table-cell-block) align-middle text-detail text-[var(--ink-dashboard)]";

export function EstimatesDashboard({ estimates }: { estimates: WorkspaceEstimateItem[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterLabel>("All");

  const counts = useMemo(
    () => Object.fromEntries(filters.map(item => [item.label, estimates.filter(e => item.match(e.status)).length])) as Record<FilterLabel, number>,
    [estimates],
  );
  const rows = useMemo(() => {
    const active = filters.find(item => item.label === filter) ?? filters[0];
    return estimates.filter(estimate => active.match(estimate.status));
  }, [estimates, filter]);

  return (
    <div
      className="flex vizora-workspace-height min-h-0 flex-col overflow-hidden bg-[var(--bg-page)] text-reading text-[var(--ink-dashboard)]"
    >
      <header className="vizora-page-heading shrink-0 vizora-page-gutter py-(--vizora-page-top)">
        <div>
          <h2 className="text-h3 leading-[1.25] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">Estimates</h2>
          <p className="mt-0.5 text-caption text-[var(--ink-secondary)]">Versioned quotes linked to customer sessions.</p>
        </div>
        <Link href="/sessions" className={btnAccent}>
          Open customer sessions
          <ArrowUpRight aria-hidden="true" />
        </Link>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="@container min-w-0 vizora-page-gutter pb-(--vizora-page-bottom)">
          <section aria-label="Estimate history" className="overflow-hidden vizora-panel vizora-density-compact">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-rule)] px-4 py-2.5">
              <div role="group" aria-label="Estimate status" className="flex flex-wrap items-center gap-1.5">
                {filters.map(item => (
                  <FilterPill key={item.label} active={filter === item.label} onClick={() => setFilter(item.label)}>
                    {item.label}
                    <span className={cn("ml-1.5 tabular-nums", filter === item.label ? "text-white/70" : "text-[var(--ink-muted)]")}>
                      {counts[item.label]}
                    </span>
                  </FilterPill>
                ))}
              </div>
              <span className="sr-only" aria-live="polite">
                {rows.length} {rows.length === 1 ? "estimate" : "estimates"}
              </span>
            </div>

            <Table stackOnTouch aria-label="Estimates" className="w-full desktop:min-w-[760px] border-collapse text-left">
                <thead role="rowgroup">
                  <tr role="row">
                    {["Estimate #", "Customer & session", "Version", "Total", "Status", "Updated"].map(heading => (
                      <th role="columnheader" key={heading} scope="col" className="border-b border-[var(--border-rule)] bg-[var(--bg-chip)] px-3.5 py-[9px] text-caption font-semibold whitespace-nowrap text-[var(--ink-muted)] select-none">
                        {heading}
                      </th>
                    ))}
                    <th role="columnheader" scope="col" className="border-b border-[var(--border-rule)] bg-[var(--bg-chip)] px-3.5 py-[9px]">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {rows.map(estimate => {
                    const state = status[estimate.status] ?? statusFallback(estimate.status);
                    const total = formatTotal(estimate.grand_total, estimate.currency);
                    const openHref = `/sessions/${estimate.session_id}/estimates/${estimate.id}`;
                    return (
                      <tr role="row"
                        key={estimate.id}
                        onClick={event => { if (!(event.target as HTMLElement).closest("a,button")) router.push(openHref); }}
                        className="cursor-pointer transition-colors duration-[120ms] motion-reduce:transition-none hover:bg-[var(--bg-row-selected)] [&:last-child>td]:border-b-0"
                      >
                        <TableCell label="Estimate" className={cn(cell, "font-semibold tabular-nums whitespace-nowrap")}>EST-{estimate.estimate_number}</TableCell>
                        <TableCell label="Customer and session" className={cell}>
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span aria-hidden="true" className="grid size-[38px] shrink-0 place-items-center rounded-lg border border-[var(--border-card)] bg-[var(--bg-avatar)] text-[var(--ink-muted)]">
                              <FileText size={16} />
                            </span>
                            <div className="min-w-0">
                              <Link href={`/sessions?status=all&session=${estimate.session_id}`}
                                className="block font-semibold break-words text-[var(--ink-primary)] hover:underline focus-visible:outline-2 focus-visible:outline-focus-ring">
                                {estimate.customer_name || estimate.session_title}
                              </Link>
                              {estimate.customer_name && (
                                <span className="mt-0.5 block text-caption text-[var(--ink-muted)]">{estimate.session_title}</span>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell label="Version" className={cn(cell, "tabular-nums whitespace-nowrap text-[var(--ink-secondary)]")}>v{estimate.revision}</TableCell>
                        <TableCell label="Total" className={cn(cell, "font-semibold tabular-nums whitespace-nowrap")}>
                          {total || <span className="font-normal text-[var(--ink-muted)]">—</span>}
                        </TableCell>
                        <TableCell label="Status" className={cell}>
                          <span className={cn("inline-flex items-center rounded-3xl px-[9px] py-0.5 text-caption font-semibold whitespace-nowrap", state.className)}>
                            {state.label}
                          </span>
                        </TableCell>
                        <TableCell label="Updated" className={cn(cell, "text-caption whitespace-nowrap text-[var(--ink-secondary)]")}>
                          <time dateTime={estimate.updated_at}>{dateFormat.format(new Date(estimate.updated_at))}</time>
                        </TableCell>
                        <TableCell label="Actions" className={cn(cell, "text-right")}>
                          <Link href={openHref} aria-label={`Open EST-${estimate.estimate_number}`} className={btnChip}>Open</Link>
                        </TableCell>
                      </tr>
                    );
                  })}

                  {!rows.length && (
                    <tr role="row">
                      <td role="cell" colSpan={7} className="px-5 py-12 text-center">
                        <p className="text-caption font-semibold text-[var(--ink-primary)]">
                          {estimates.length ? "No estimates in this status" : "No estimates yet"}
                        </p>
                        <p className="mt-1 text-caption text-[var(--ink-muted)]">
                          {estimates.length ? "Choose another status to see estimates." : "Create an estimate from a customer session."}
                        </p>
                        {estimates.length > 0 && (
                          <button type="button" className={cn(btnSecondary, "mt-4")} onClick={() => setFilter("All")}>Show all estimates</button>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </Table>
          </section>
        </div>
      </div>
    </div>
  );
}