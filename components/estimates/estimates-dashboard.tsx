"use client";

import { useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, FileText } from "lucide-react";
import type { WorkspaceEstimateItem } from "@/lib/estimates/service";
import { cn } from "@/lib/utils";

// Same token set as the Vizora catalogue, plus status tokens that were hardcoded hex before.
const vizoraTokens = {
  "--bg-page": "#f7f6f8",
  "--bg-surface": "#ffffff",
  "--bg-chip": "#f7f7f7",
  "--bg-action-chip": "#f8f8f8",
  "--bg-row-selected": "#fafafa",
  "--bg-avatar": "#f4f3f3",
  "--ink-primary": "#111111",
  "--ink-dashboard": "#151515",
  "--ink-secondary": "#777777",
  "--ink-muted": "#999999",
  "--border-card": "#e6e6e6",
  "--border-rule": "#eeeeee",
  "--border-input": "#dddddd",
  "--accent-tan": "#957053",
  "--accent-tan-hover": "#816046",
  "--status-won-bg": "#d5efe1",
  "--status-won-ink": "#3d7a54",
  "--status-neutral-bg": "#f2f1f3",
  "--status-neutral-ink": "#555555",
  "--status-sent-bg": "#f5eee2",
  "--status-sent-ink": "#8a6d3b",
  "--status-lost-bg": "#fde8e8",
  "--status-lost-ink": "#b04a4a",
} as CSSProperties;

const btnBase =
  "inline-flex h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[30px] px-3.5 text-[12.5px] font-medium transition-[background-color,border-color] duration-150 motion-reduce:transition-none [&_svg]:size-3.5";
const btnAccent = `${btnBase} bg-[var(--accent-tan)] text-white hover:bg-[var(--accent-tan-hover)]`;
const btnSecondary = `${btnBase} border border-[var(--border-input)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-chip)]`;
const btnChip =
  "inline-flex h-7 items-center rounded-lg border border-[var(--border-card)] bg-[var(--bg-action-chip)] px-2.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:border-[var(--border-input)] hover:bg-[var(--bg-chip)]";

const filters = [
  { label: "All", match: () => true },
  { label: "Draft", match: (status: string) => status === "draft" },
  { label: "Sent", match: (status: string) => status === "shared" },
  { label: "Accepted", match: (status: string) => status === "accepted" },
  // Previously rejected/expired rows were visible under "All" only.
  { label: "Closed", match: (status: string) => status === "rejected" || status === "expired" },
] as const;

type FilterLabel = (typeof filters)[number]["label"];

const status: Record<string, { label: string; className: string }> = {
  accepted: { label: "Accepted", className: "bg-[var(--status-won-bg)] text-[var(--status-won-ink)]" },
  shared: { label: "Sent", className: "bg-[var(--status-sent-bg)] text-[var(--status-sent-ink)]" },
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

function FilterPill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-[20px] border px-[11px] py-1 text-xs transition-colors duration-150 motion-reduce:transition-none",
        active
          ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-white"
          : "border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-input)] hover:text-[var(--ink-primary)]",
      )}
    >
      {children}
    </button>
  );
}

const cell = "border-b border-[var(--border-rule)] px-3.5 py-[11px] align-middle text-[13px] text-[var(--ink-dashboard)]";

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
      style={vizoraTokens}
      className="flex h-[calc(100dvh-3.75rem)] min-h-0 flex-col overflow-hidden bg-[var(--bg-page)] text-[13px] leading-[1.45] text-[var(--ink-dashboard)]"
    >
      <header className="flex shrink-0 flex-wrap items-end justify-between gap-4 px-6 pt-5 pb-[18px] max-[820px]:px-3.5 max-[820px]:pt-4">
        <div>
          <h2 className="text-xl leading-[1.25] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">Estimates</h2>
          <p className="mt-0.5 text-[12.5px] text-[var(--ink-secondary)]">Versioned quotes linked to customer sessions.</p>
        </div>
        <Link href="/sessions" className={btnAccent}>
          Open customer sessions
          <ArrowUpRight aria-hidden="true" />
        </Link>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="@container min-w-0 px-6 pb-9 max-[820px]:px-3.5 max-[820px]:pb-7">
          <section aria-label="Estimate history" className="overflow-hidden rounded-[14px] border border-[var(--border-card)] bg-[var(--bg-surface)]">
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

            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr>
                    {["Estimate #", "Customer & session", "Version", "Total", "Status", "Updated"].map(heading => (
                      <th key={heading} scope="col" className="border-b border-[var(--border-rule)] bg-[var(--bg-chip)] px-3.5 py-[9px] text-[11px] font-semibold whitespace-nowrap text-[var(--ink-muted)] select-none">
                        {heading}
                      </th>
                    ))}
                    <th scope="col" className="border-b border-[var(--border-rule)] bg-[var(--bg-chip)] px-3.5 py-[9px]">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(estimate => {
                    const state = status[estimate.status] ?? statusFallback(estimate.status);
                    const total = formatTotal(estimate.grand_total, estimate.currency);
                    const openHref = `/sessions/${estimate.session_id}/estimates/${estimate.id}`;
                    return (
                      <tr
                        key={estimate.id}
                        onClick={event => { if (!(event.target as HTMLElement).closest("a,button")) router.push(openHref); }}
                        className="cursor-pointer transition-colors duration-[120ms] motion-reduce:transition-none hover:bg-[var(--bg-row-selected)] [&:last-child>td]:border-b-0"
                      >
                        <td className={cn(cell, "font-semibold tabular-nums whitespace-nowrap")}>EST-{estimate.estimate_number}</td>
                        <td className={cell}>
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
                                <span className="mt-0.5 block text-[11.5px] text-[var(--ink-muted)]">{estimate.session_title}</span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className={cn(cell, "tabular-nums whitespace-nowrap text-[var(--ink-secondary)]")}>v{estimate.revision}</td>
                        <td className={cn(cell, "font-semibold tabular-nums whitespace-nowrap")}>
                          {total || <span className="font-normal text-[var(--ink-muted)]">—</span>}
                        </td>
                        <td className={cell}>
                          <span className={cn("inline-flex items-center rounded-3xl px-[9px] py-0.5 text-[11px] font-semibold whitespace-nowrap", state.className)}>
                            {state.label}
                          </span>
                        </td>
                        <td className={cn(cell, "text-xs whitespace-nowrap text-[var(--ink-secondary)]")}>
                          <time dateTime={estimate.updated_at}>{dateFormat.format(new Date(estimate.updated_at))}</time>
                        </td>
                        <td className={cn(cell, "text-right")}>
                          <Link href={openHref} aria-label={`Open EST-${estimate.estimate_number}`} className={btnChip}>Open</Link>
                        </td>
                      </tr>
                    );
                  })}

                  {!rows.length && (
                    <tr>
                      <td colSpan={7} className="px-5 py-12 text-center">
                        <p className="text-[13px] font-semibold text-[var(--ink-primary)]">
                          {estimates.length ? "No estimates in this status" : "No estimates yet"}
                        </p>
                        <p className="mt-1 text-[12px] text-[var(--ink-muted)]">
                          {estimates.length ? "Choose another status to see estimates." : "Create an estimate from a customer session."}
                        </p>
                        {estimates.length > 0 && (
                          <button type="button" className={cn(btnSecondary, "mt-4")} onClick={() => setFilter("All")}>Show all estimates</button>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}