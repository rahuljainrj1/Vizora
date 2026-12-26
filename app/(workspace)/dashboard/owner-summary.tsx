"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp } from "lucide-react";
import type { OwnerMetric } from "@/lib/owner-metrics";
import { Card } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import styles from "./dashboard.module.css";

export function OwnerSummary({ metrics, name = "Showroom estimates" }: { name?: string; metrics: OwnerMetric[] }) {
  const [selected, select] = useState<number | null>(null);
  const [offset, setOffset] = useState(0);
  const current = selected === null ? null : metrics[selected];
  const start = current && offset < current.rows.length ? offset : 0;
  return <section aria-label={name} className="grid min-w-0 gap-3">
    <div className={styles.metrics}>
      {metrics.map(({ label, value, context, rows }, index) => {
        const expanded = selected === index;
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
    {current && <Card className={styles.lowerCard}>
      <h3 className={styles.lowerHeader}>{current.label} · {current.rows.length}</h3>
      <ul className={styles.compactList}>
        {current.rows.slice(start, start + 5).map(row => <li key={row.id}>
          <Link href={row.href} className="flex flex-wrap items-center justify-between gap-2 px-(--vizora-card-padding) py-3 text-detail hover:bg-surface-card">
            <span className="grid min-w-0 gap-1 [overflow-wrap:anywhere]">
              <strong>{row.customer}</strong><span className="text-caption text-body">{row.detail}</span>
            </span>
            <span className={styles.next}>{row.action}<ArrowRight size={14} aria-hidden /></span>
          </Link>
        </li>)}
      </ul>
      <Pagination label={current.label} offset={start} pageSize={5} total={current.rows.length}
        onPageChange={setOffset} className="border-t border-hairline p-3" />
    </Card>}
  </section>;
}
