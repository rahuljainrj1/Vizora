"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProductOverviewStats } from "@/lib/catalogue/types";

const formatCount = new Intl.NumberFormat("en-IN");
const formatAverage = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const formatDay = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const dayLabel = (date: string) => formatDay.format(new Date(date + "T00:00:00Z"));

const groups = [
  { value: "categories", label: "Category" },
  { value: "finishes", label: "Colour / finish" },
  { value: "materials", label: "Material" },
] as const;

export function ProductOverview({ active, archived, stats, loading, error, retry }: {
  active?: number;
  archived?: number;
  stats?: ProductOverviewStats;
  loading: boolean;
  error: boolean;
  retry: () => void;
}) {
  const [groupBy, setGroupBy] = useState<typeof groups[number]["value"]>("categories");
  const added = stats?.daily.reduce((total, day) => total + day.count, 0) ?? 0;
  const peak = stats?.daily.reduce((highest, day) => Math.max(highest, day.count), 1) ?? 1;
  const breakdown = stats?.[groupBy] ?? [];
  const largestGroup = breakdown[0]?.count || 1;
  const groupLabel = groups.find(group => group.value === groupBy)?.label;

  return (
    <section aria-labelledby="product-overview-title" className="@container grid gap-4">
      <h2 id="product-overview-title" className="text-h4 font-semibold tracking-tight">Product overview</h2>

      <Card>
        <dl className="grid grid-cols-2 @sm:grid-cols-3">
          {[["Active products", active], ["Archived products", archived]].map(([label, count], index) => (
            <div key={label} className={index ? "min-w-0 border-l border-hairline p-3" : "min-w-0 p-3"}>
              <dt className="text-caption font-medium text-muted">{label}</dt>
              <dd className="mt-1 text-h3 font-semibold tabular-nums">{typeof count === "number" ? formatCount.format(count) : "—"}</dd>
            </div>
          ))}
          <div className="col-span-2 min-w-0 border-t border-hairline p-3 @sm:col-span-1 @sm:border-t-0 @sm:border-l">
            <dt className="text-caption font-medium text-muted">Avg. products per catalogue</dt>
            <dd className="mt-1 text-h3 font-semibold tabular-nums">
              {typeof stats?.averageProductsPerCatalogue === "number" ? formatAverage.format(stats.averageProductsPerCatalogue) : "—"}
            </dd>
            {stats && !stats.catalogueCount && <dd className="mt-1 text-caption text-muted">No saved catalogues</dd>}
          </div>
        </dl>
      </Card>

      {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-danger/20 bg-danger-soft p-3 text-detail text-danger">
        <p>Couldn’t refresh SKU statistics.</p><Button size="sm" variant="outline" onClick={retry}>Retry</Button>
      </div>}
      {loading && !stats && <div role="status" className="grid gap-3">
        <span className="sr-only">Loading SKU statistics</span>
        <Skeleton className="h-48 bg-surface-card motion-reduce:animate-none" />
        <Skeleton className="h-36 bg-surface-card motion-reduce:animate-none" />
      </div>}

      {stats && <>
        <Card>
          <CardHeader className="p-3 sm:p-5">
            <CardTitle>New SKUs</CardTitle>
            <CardDescription>{dayLabel(stats.daily[0].date)} to {dayLabel(stats.daily[stats.daily.length - 1].date)} · Last 30 days</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 px-3 pb-4 sm:px-5">
            <dl className="grid grid-cols-2 gap-3">
              <div><dt className="text-caption font-medium text-muted">SKUs added</dt><dd className="mt-1 text-h2 font-semibold tabular-nums">{formatCount.format(added)}</dd></div>
              <div><dt className="text-caption font-medium text-muted">Average per day</dt><dd className="mt-1 text-h2 font-semibold tabular-nums">{formatAverage.format(added / stats.daily.length)}</dd></div>
            </dl>
            {added > 0 ? (
              <ul aria-label="New SKUs by day" className="flex h-16 items-end gap-px border-b border-hairline sm:gap-1">
                {stats.daily.map(day => <li key={day.date} title={`${dayLabel(day.date)} · ${day.count} added`} className="flex flex-1 items-end">
                  <span className="sr-only">{dayLabel(day.date)}, {day.count} added</span>
                  <span aria-hidden="true" className={day.count > 0 ? "w-full rounded-t-sm bg-accent" : "w-full bg-hairline"} style={{ height: day.count > 0 ? `${64 * day.count / peak}px` : "2px" }} />
                </li>)}
              </ul>
            ) : <p className="text-detail text-muted">No SKUs added in this period.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-wrap items-start justify-between gap-2 p-3 sm:p-5">
            <div><CardTitle>Active SKUs</CardTitle><CardDescription>By {groupLabel?.toLowerCase()}</CardDescription></div>
            <Select className="w-full sm:w-auto" aria-label="Group active SKUs by" value={groupBy} onChange={event => {
              const group = groups.find(group => group.value === event.target.value);
              if (group) setGroupBy(group.value);
            }}>
              {groups.map(group => <option key={group.value} value={group.value}>{group.label}</option>)}
            </Select>
          </CardHeader>
          <CardContent className="px-3 pb-4 sm:px-5">
            {breakdown.length ? <ul aria-label={`Active SKUs by ${groupLabel?.toLowerCase()}`} className="space-y-3">
              {breakdown.map(({ label, count }) => <li key={label} className="grid gap-1.5">
                <div className="flex items-start justify-between gap-2 text-detail">
                  <span className="min-w-0 break-words">{label}</span>
                  <span className="shrink-0 font-medium tabular-nums">{formatCount.format(count)}</span>
                </div>
                <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-surface-card">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${100 * count / largestGroup}%` }} />
                </div>
              </li>)}
            </ul> : <p className="text-detail text-muted">No active SKUs.</p>}
          </CardContent>
        </Card>
      </>}
    </section>
  );
}
