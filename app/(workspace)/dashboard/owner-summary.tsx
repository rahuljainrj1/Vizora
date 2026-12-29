"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { OwnerMetric } from "@/lib/owner-metrics";
import { useReminders, dueLabel } from "@/components/app/reminders";
import { FilterPill } from "@/components/ui/button";
import type { SalesAction } from "@/lib/sales-action";
import { Card } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import styles from "./dashboard.module.css";

export function OwnerSummary({ metrics, name = "Showroom estimates", followUp }: {
  name?: string; metrics: OwnerMetric[]; followUp?: { metric: OwnerMetric; open: (id: string) => void };
}) {
  const [selected, select] = useState<number | null>(null);
  const [offset, setOffset] = useState(0);
  const current = selected === null ? null : metrics[selected];
  const start = current && offset < current.rows.length ? offset : 0;
  const isWork = name === "Open work";
  const metricsPanel = (
    <div className={isWork ? styles.workMetrics : styles.metrics}>
      {metrics.map(({ label, value, context, rows }, index) => {
        const expanded = selected === index && rows.length > 0;
        const Icon = expanded ? ChevronUp : ChevronDown;
        return <Card key={label} asChild interactive className={styles.metricCard}>
          <button type="button" disabled={!rows.length} aria-expanded={expanded}
            onClick={() => { select(expanded ? null : index); setOffset(0); }}>
            <span className="flex w-full items-start justify-between gap-1 text-detail font-medium">
              {label}{rows.length > 0 && <Icon size={16} className="shrink-0" aria-hidden />}
            </span>
            <span className={styles.metricValue}>{value}</span>
            <span className={styles.metricContext}>{context}</span>
          </button>
        </Card>;
      })}
    </div>
  );
  const clear = isWork && metrics.length === 5 && metrics.every(metric =>
    metric.value === "0" && metric.rows.length === 0
  );
  return <section aria-label={name} className="grid min-w-0 gap-3">
    {clear ? <details className={styles.clearWork}>
      <summary>No pending quotes, replies, closures or overdue follow-ups</summary>
      {metricsPanel}
    </details> : metricsPanel}
    {current && current.rows.length > 0 && <Card className={styles.lowerCard}>
      <h3 className={styles.lowerHeader}>{current.label} · {current.rows.length}</h3>
      <ul className={styles.compactList}>
        {current.rows.slice(start, start + 5).map(row => {
          const className = "flex w-full flex-wrap items-center justify-between gap-2 px-(--vizora-card-padding) py-3 text-left text-detail hover:bg-surface-card";
          const content = <>
            <span className="grid min-w-0 gap-1 [overflow-wrap:anywhere]">
              <strong>{row.customer}</strong><span className="text-caption text-body">{row.detail}</span>
            </span>
            <span className={styles.next}>{row.action}</span>
          </>;
          return <li key={row.id}>{followUp && current === followUp.metric
            ? <button type="button" className={className} onClick={() => followUp.open(row.id)}>{content}</button>
            : <Link href={row.href} className={className}>{content}</Link>}</li>;
        })}
      </ul>
      <Pagination label={current.label} offset={start} pageSize={5} total={current.rows.length}
        onPageChange={setOffset} className="border-t border-hairline p-3" />
    </Card>}
  </section>;
}

export function OwnerBrief({ work, sales, pipeline, actions, days }: {
  work: OwnerMetric[]; sales: OwnerMetric[] | null; pipeline: OwnerMetric[] | null;
  actions: Record<string, SalesAction | null>; days: number;
}) {
  const { enabled, failed, rows, now, compose } = useReminders();
  const [view, setView] = useState("Open work");
  const due = enabled ? rows.filter(row => actions[row.session_id] && Date.parse(row.due_at) <= now.getTime())
    .sort((a,b) => Date.parse(a.due_at) - Date.parse(b.due_at)) : [];
  const overdue: OwnerMetric = {
    label: "Overdue follow-ups", value: enabled ? String(due.length) : "—",
    context: enabled ? (due.length ? "Oldest due " + dueLabel(due[0]) : "No overdue reminders")
      : failed ? "Follow-ups unavailable" : "Waiting for reminders",
    rows: due.map(row => ({
      id: row.session_id, customer: row.sessions.customer_name || row.sessions.title,
      detail: [row.sessions.customer_name && row.sessions.title, row.sessions.assigned_salesperson || "Unassigned", dueLabel(row), row.note].filter(Boolean).join(" · "),
      action: "Follow up now", href: "/sessions?status=all&session=" + row.session_id,
    })),
  };
  const panels: Record<string, OwnerMetric[] | null> = {
    "Open work": [...work.slice(0,2), overdue, ...work.slice(2)],
    "Sales outcomes": sales,
    "Estimate details": pipeline,
  };
  const selected = panels[view] ? view : "Open work";
  return <section className="grid min-w-0 gap-3" aria-label="Showroom overview">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div role="group" aria-label="Showroom reports" className="flex flex-wrap gap-2">
        {Object.keys(panels).map(label => panels[label] &&
          <FilterPill key={label} active={selected === label} onClick={() => setView(label)}>{label}</FilterPill>)}
      </div>
      <Link className="py-2 text-detail font-medium text-accent hover:underline underline-offset-2" href={`/analytics?days=${days}`}>Team performance</Link>
    </div>
    <OwnerSummary key={selected} name={selected} metrics={panels[selected]!} followUp={{ metric: overdue, open: id => {
      const row = due.find(item => item.session_id === id);
      if (row) compose({...row.sessions, id, action: actions[id]});
    } }} />
  </section>;
}
