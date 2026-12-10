import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { WorkspacePage } from "@/components/app/workspace-page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getShowroomInsights } from "@/lib/supabase/showroom-insights";
import { requireVendorPage } from "@/lib/supabase/auth";
import { CSSProperties } from "react";

const number = new Intl.NumberFormat("en-IN");
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const formatDay = (iso: string) => day.format(new Date(`${iso}T00:00:00Z`));
const share = (part?: number, whole?: number) =>
  part === undefined || !whole ? null : `${Math.round((part / whole) * 100)}%`;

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
  "--status-info-bg": "#eaeff8",
  "--status-info-ink": "#4a5f8a",
} as CSSProperties;

export default async function AnalyticsPage() {
  const context = await requireVendorPage();
  const insights = await getShowroomInsights(context, 30, new Date()).catch(() => null);

  const metrics = [
    { label: "Sessions started", value: insights?.started, note: "Last 30 days" },
    { label: "Sessions viewed", value: insights?.viewed, note: share(insights?.viewed, insights?.started), of: "of started" },
    { label: "Sessions with interest", value: insights?.interested, note: share(insights?.interested, insights?.viewed), of: "of viewed" },
    { label: "Active sessions", value: insights?.active, note: "Open right now" },
  ];

  const trend = insights?.trend ?? [];
  const hasActivity = trend.some(b => b.started || b.viewed);
  const peak = Math.max(1, ...trend.flatMap(b => [b.started, b.viewed]));
  const products = insights?.products ?? [];
  const topCount = Math.max(1, products[0]?.count ?? 1);
  const barHeight = (n: number) => (n ? `${Math.max(2, (n / peak) * 100)}%` : "0%");

  return (
    <WorkspacePage title="Analytics">
      <div style={vizoraTokens} className="mx-auto grid w-full max-w-[100rem] gap-4 px-4 py-6 md:px-7 lg:gap-5 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-3">

          <div>
            <h2 className="text-xl leading-[1.25] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">Analytics</h2>
            <p className="mt-0.5 text-[12.5px] text-[var(--ink-secondary)]">Showroom conversion velocity, deal size, and product selection trends.</p>
          </div>

        </header>

        {!insights && (
          <p role="alert" className="rounded-panel border border-danger/20 bg-danger-soft p-3 text-sm text-danger">
            Couldn’t load analytics. Refresh the page to try again.
          </p>
        )}

        <dl aria-label="Showroom analytics summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {metrics.map(({ label, value, note, of }) => (
            <Card key={label} className="min-w-0 p-4 sm:p-5">
              <dt className="text-xs font-medium text-muted">{label}</dt>
              <dd className="mt-3 text-2xl font-semibold tabular-nums sm:text-3xl">
                {value === undefined ? "—" : number.format(value)}
              </dd>
              <dd className="mt-1 text-xs text-muted">
                {of ? (note ? `${note} ${of}` : "—") : note}
              </dd>
            </Card>
          ))}
        </dl>

        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader className="border-b border-hairline p-4 sm:px-5 sm:py-4">
              <CardTitle className="text-sm">Session activity</CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-5">
              {hasActivity ? (
                <>
                  <div className="mb-4 flex gap-4 text-xs text-muted">
                    <span className="inline-flex items-center gap-2"><i className="size-2 rounded-sm bg-ink/25" />Started</span>
                    <span className="inline-flex items-center gap-2"><i className="size-2 rounded-sm bg-accent" />Viewed</span>
                    <span className="ml-auto tabular-nums">Peak {number.format(peak)} a day</span>
                  </div>
                  <div className="relative">
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-rows-4">
                      {[0, 1, 2, 3].map(i => <div key={i} className="border-t border-hairline" />)}
                    </div>
                    <ul aria-label="Daily session activity" className="relative flex h-48 items-end gap-1 border-b border-hairline">
                      {trend.map(b => (
                        <li
                          key={b.date}
                          title={`${formatDay(b.date)}: ${b.started} started, ${b.viewed} viewed`}
                          className="flex h-full min-w-0 flex-1 items-end justify-center gap-px"
                        >
                          <span className="sr-only">{formatDay(b.date)}: {b.started} started, {b.viewed} viewed</span>
                          <i aria-hidden="true" className="w-1/2 rounded-t-sm bg-ink/25" style={{ height: barHeight(b.started) }} />
                          <i aria-hidden="true" className="w-1/2 rounded-t-sm bg-accent" style={{ height: barHeight(b.viewed) }} />
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="mt-2 flex justify-between text-[11px] text-muted">
                    <span>{formatDay(trend[0].date)}</span>
                    <span>{formatDay(trend[trend.length - 1].date)}</span>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted">
                  {insights ? (
                    <>No sessions yet. <Link className="font-medium text-ink underline underline-offset-2" href="/sessions">Start a session</Link> and share it with a customer to see activity here.</>
                  ) : "Activity is unavailable."}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-hairline p-4 sm:px-5 sm:py-4">
              <div>
                <CardTitle className="text-sm">Most shortlisted products</CardTitle>
                <p className="mt-1 text-xs text-muted">Number of customer sessions that shortlisted each product</p>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/products">Products <ArrowUpRight size={14} aria-hidden="true" /></Link>
              </Button>
            </CardHeader>
            <CardContent className="p-4 sm:p-5">
              {products.length ? (
                <ol className="grid gap-4">
                  {products.map(p => (
                    <li key={p.id}>
                      <div className="mb-1.5 flex justify-between gap-3 text-xs">
                        <Link className="min-w-0 truncate font-medium hover:underline" href={`/products?product=${p.id}`}>{p.name}</Link>
                        <span className="shrink-0 font-semibold tabular-nums">{number.format(p.count)}</span>
                      </div>
                      <div className="h-[7px] overflow-hidden rounded bg-surface-elevated" aria-hidden="true">
                        <div className="h-full rounded bg-accent/70" style={{ width: `${Math.max(5, (p.count / topCount) * 100)}%` }} />
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted">
                  {insights ? "No shortlists yet. Products customers shortlist will rank here." : "Product interest is unavailable."}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </WorkspacePage>
  );
}