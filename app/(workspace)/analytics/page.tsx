import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { WorkspacePage } from "@/components/app/workspace-page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { insightStart, type InsightDays } from "@/lib/showroom-insights";
import { teamPerformance } from "@/lib/owner-metrics";
import { TeamReport } from "./team-report";
import { getOverdueReminders, getShowroomInsights } from "@/lib/supabase/showroom-insights";
import { requireVendorPage } from "@/lib/supabase/auth";

const number = new Intl.NumberFormat("en-IN");
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const formatDay = (iso: string) => day.format(new Date(`${iso}T00:00:00Z`));
const share = (part?: number, whole?: number) =>
  part === undefined || !whole ? null : `${Math.round((part / whole) * 100)}%`;


export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const context = await requireVendorPage();
  const period = Number((await searchParams).days);
  const days: InsightDays = period === 7 || period === 90 ? period : 30;
  const bucket = days === 7 ? "day" : days === 30 ? "3 days" : "week";
  const now = new Date();
  const [insights, reminders] = await Promise.all([
    getShowroomInsights(context, days, now).catch(() => null),
    getOverdueReminders(context, now).catch(() => null),
  ]);
  const report = insights?.sessions.some(s => s.sale_version !== undefined)
    ? teamPerformance(insights.sessions, reminders, insightStart(days, now), now, days) : null;

  const metrics = [
    { label: "Sessions started", value: insights?.started, note: `Last ${days} days` },
    { label: "New sessions opened", value: insights?.newlyViewed, note: share(insights?.newlyViewed, insights?.started), of: "of new sessions" },
    { label: "Opened with interest", value: insights?.newlyInterested, note: share(insights?.newlyInterested, insights?.newlyViewed), of: "of new sessions opened" },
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
      <div className="vizora-page vizora-page-flow">
        <header className="vizora-page-heading">

          <div>
            <h2 className="text-h1 font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">Analytics</h2>
            <p className="mt-0.5 text-caption text-[var(--ink-secondary)]">Interest includes shortlists, notes, discussions and estimate activity.</p>
          </div>

          <nav aria-label="Reporting period" className="flex flex-wrap gap-2">
            {[7,30,90].map(n => <Button key={n} asChild size="chip" variant={days === n ? "ink" : "outline"}>
              <Link href={`/analytics?days=${n}`} aria-current={days === n ? "page" : undefined}>{n} days</Link>
            </Button>)}
          </nav>
        </header>

        {!insights && (
          <p role="alert" className="rounded-panel border border-danger/20 bg-danger-soft p-3 text-detail text-danger">
            Couldn’t load analytics. Refresh the page to try again.
          </p>
        )}

        <dl aria-label="Showroom analytics summary" className="grid grid-cols-2 gap-3 desktop:grid-cols-4">
          {metrics.map(({ label, value, note, of }) => (
            <Card key={label} className="min-w-0 p-4 sm:p-5">
              <dt className="text-caption font-medium text-muted">{label}</dt>
              <dd className="mt-3 text-h2 font-semibold tabular-nums sm:text-h1">
                {value === undefined ? "—" : number.format(value)}
              </dd>
              <dd className="mt-1 text-caption text-muted">
                {of ? (note ? `${note} ${of}` : "—") : note}
              </dd>
            </Card>
          ))}
        </dl>
        {report && <TeamReport key={days} report={report} days={days} unavailable={!reminders} />}

        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader className="border-b border-hairline p-4 sm:px-5 sm:py-4">
              <CardTitle className="text-detail">Session activity · All sessions</CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-5">
              {hasActivity ? (
                <>
                  <div className="mb-4 flex gap-4 text-caption text-muted">
                    <span className="inline-flex items-center gap-2"><i className="size-2 rounded-sm bg-ink/25" />Started</span>
                    <span className="inline-flex items-center gap-2"><i className="size-2 rounded-sm bg-accent" />Viewed</span>
                    <span className="ml-auto tabular-nums">Peak {number.format(peak)} per {bucket}</span>
                  </div>
                  <div className="relative">
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-rows-4">
                      {[0, 1, 2, 3].map(i => <div key={i} className="border-t border-hairline" />)}
                    </div>
                    <ul aria-label={`Session activity per ${bucket}`} className="relative flex h-48 items-end gap-1 border-b border-hairline">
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
                  <div className="mt-2 flex justify-between text-caption text-muted">
                    <span>{formatDay(trend[0].date)}</span>
                    <span>{formatDay(trend[trend.length - 1].date)}</span>
                  </div>
                </>
              ) : (
                <p className="text-detail text-muted">
                  {insights ? (
                    <>No activity in the last {days} days. <Link className="font-medium text-ink underline underline-offset-2" href="/sessions">Start a session</Link> and share it with a customer to see activity here.</>
                  ) : "Activity is unavailable."}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-hairline p-4 sm:px-5 sm:py-4">
              <div>
                <CardTitle className="text-detail">Most shortlisted products</CardTitle>
                <p className="mt-1 text-caption text-muted">Sessions with a shortlist or selection update in the last {days} days</p>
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
                      <div className="mb-1.5 flex justify-between gap-3 text-caption">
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
                <p className="text-detail text-muted">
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