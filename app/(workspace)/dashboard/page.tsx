import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronDown, Plus } from "lucide-react";
import { WorkspacePage } from "@/components/app/workspace-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { type InsightDays } from "@/lib/showroom-insights";
import { requireVendorPage } from "@/lib/supabase/auth";
import { getShowroomInsights } from "@/lib/supabase/showroom-insights";
import { normalizeWorkspaceRole, workspaceRoleCookie } from "@/lib/workspace-role";

const periods: InsightDays[] = [7, 30, 90];
const count = new Intl.NumberFormat("en-IN");
const date = new Intl.DateTimeFormat("en-IN", { month: "short", day: "numeric", timeZone: "UTC" });
const sessionsHref = "/sessions?status=all";
const dayLabel = (value: string) => date.format(new Date(value + "T00:00:00Z"));
const focusClass = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const [context, params, cookieStore] = await Promise.all([requireVendorPage(), searchParams, cookies()]);
  const days = periods.find(period => String(period) === params.days) ?? 30;
  const owner = normalizeWorkspaceRole(cookieStore.get(workspaceRoleCookie)?.value) === "owner";
  const now = new Date();
  const [insights, review] = await Promise.all([
    getShowroomInsights(context, days, now).catch(() => null),
    owner ? context.client.from("catalogue_candidates").select("id", { count: "exact", head: true })
      .eq("vendor_id", context.vendor.id).eq("status", "pending_review") : null,
  ]);
  const reviewCount = review && !review.error ? review.count ?? 0 : 0;
  const metrics = [
    { label: "Sessions started", value: insights?.started, context: "Created in this period" },
    { label: "Sessions viewed", value: insights?.viewed, context: "Unique sessions opened" },
    { label: "Sessions with interest", value: insights?.interested, context: "Shortlist, note or discussion" },
    { label: "Active sessions", value: insights?.active, context: "All open sessions" },
  ];
  const trend = insights?.trend ?? [];
  const trendMax = trend.reduce((peak, item) => Math.max(peak, item.started, item.viewed), 1);
  const hasTrend = trend.some(item => item.started || item.viewed);
  const productMax = insights?.products[0]?.count ?? 1;

  return (
    <WorkspacePage title="Dashboard">
      <div className="mx-auto grid max-w-[100rem] gap-4 px-4 py-5 md:px-6 lg:gap-5">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Showroom dashboard</h2>
            <p className="mt-1 text-sm text-muted">Customer sessions and product interest</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="shadow-none" aria-label={`Reporting period: Last ${days} days`}>
                  <CalendarDays size={16} className="text-muted" aria-hidden="true" />
                  Last {days} days
                  <ChevronDown size={14} className="text-muted" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-40">
                {periods.map(period => (
                  <DropdownMenuItem key={period} asChild>
                    <Link href={period === 30 ? "/dashboard" : `/dashboard?days=${period}`} scroll={false}
                      aria-current={days === period ? "page" : undefined} className="justify-between">
                      Last {period} days
                      {days === period && <Check aria-hidden="true" />}
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button asChild><Link href="/sessions/create"><Plus size={16} aria-hidden="true" /> New session</Link></Button>
          </div>
        </header>

        {!insights && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-panel border border-danger/20 bg-danger-soft p-3 text-sm text-danger">
          <p>Couldn’t load showroom activity.</p>
          <Button asChild size="sm" variant="outline"><a href={days === 30 ? "/dashboard" : `/dashboard?days=${days}`}>Retry</a></Button>
        </div>}

        <dl aria-label="Sales activity summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {metrics.map(item => <Card key={item.label} className="min-w-0 p-3 sm:p-4">
            <dt className="text-sm font-medium">{item.label}</dt>
            <dd className="mt-2 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{item.value === undefined ? "—" : count.format(item.value)}</dd>
            <dd className="mt-1 text-xs text-muted">{item.context}</dd>
          </Card>)}
        </dl>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader className="flex flex-wrap items-start justify-between gap-2 p-4 sm:p-5">
              <div>
                <CardTitle>Follow-up queue</CardTitle>
                <CardDescription>Recent customer signals and unopened links</CardDescription>
              </div>
              <Button asChild size="sm" variant="ghost" className="px-2"><Link href={sessionsHref}>All sessions <ArrowUpRight size={14} aria-hidden="true" /></Link></Button>
            </CardHeader>
            {insights?.followUps.length ? <ul className="divide-y divide-hairline border-t border-hairline">
              {insights.followUps.map(({ session, status, priority }) => <li key={session.id}>
                <Link href={`${sessionsHref}&session=${session.id}`} className={`flex min-h-16 items-center gap-3 px-4 py-2.5 hover:bg-surface-card sm:px-5 ${focusClass}`}>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold">{session.customer_name || session.title}</p>
                    {session.customer_name && <p className="break-words text-xs text-muted">{session.title}</p>}
                  </div>
                  <Badge variant={priority <= 1 ? "accent" : "outline"} className="max-w-[45%] whitespace-normal">{status}</Badge>
                  <ArrowRight size={16} className="shrink-0 text-muted" aria-hidden="true" />
                </Link>
              </li>)}
            </ul> : <CardContent className="px-4 pb-4 pt-0 text-sm text-muted sm:px-5">
              {insights ? "No active sessions need follow-up." : "Follow-up activity is unavailable."}
            </CardContent>}
          </Card>

          <Card className="flex flex-col">
            <CardHeader className="p-4 sm:p-5">
              <CardTitle>Session activity</CardTitle>
              <CardDescription>{days === 7 ? "Daily" : days === 30 ? "Every three days" : "Weekly"} · Last {days} days</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col gap-3 px-4 pb-4 pt-0 sm:px-5">
              {hasTrend ? <>
                <ul aria-label="Session activity over time" className="flex min-h-28 flex-1 items-stretch gap-1 border-b border-hairline">
                  {trend.map(bucket => <li key={bucket.date} title={`${dayLabel(bucket.date)} · ${bucket.started} started · ${bucket.viewed} viewed`}
                    className="relative grid min-w-0 flex-1 grid-cols-2 grid-rows-1 items-end gap-px">
                    <span className="sr-only">{dayLabel(bucket.date)}, {bucket.started} started, {bucket.viewed} viewed</span>
                    <span aria-hidden="true" className="rounded-t-sm bg-ink/25" style={{ height: `${bucket.started / trendMax * 100}%` }} />
                    <span aria-hidden="true" className="rounded-t-sm bg-accent" style={{ height: `${bucket.viewed / trendMax * 100}%` }} />
                  </li>)}
                </ul>
                <div className="flex justify-between text-xs text-muted"><span>{dayLabel(trend[0].date)}</span><span>{date.format(now)}</span></div>
                <div className="flex flex-wrap gap-4 text-xs text-muted">
                  <span className="inline-flex items-center gap-2"><i className="size-2 rounded-sm bg-ink/25" /> Started</span>
                  <span className="inline-flex items-center gap-2"><i className="size-2 rounded-sm bg-accent" /> Viewed</span>
                </div>
              </> : <p className="text-sm text-muted">{insights ? "No sessions started or viewed in this period." : "Session activity is unavailable."}</p>}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader className="flex flex-wrap items-start justify-between gap-2 p-4 sm:p-5">
            <div>
              <CardTitle>Most shortlisted products</CardTitle>
              <CardDescription>By number of customer sessions in this period</CardDescription>
            </div>
            <Button asChild size="sm" variant="ghost" className="px-2"><Link href="/products">View products <ArrowUpRight size={14} aria-hidden="true" /></Link></Button>
          </CardHeader>
          <CardContent className="px-4 pb-4 pt-0 sm:px-5">
            {insights?.products.length ? <ul aria-label="Shortlisted products" className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {insights.products.map(product => <li key={product.id} className="min-w-0">
                <Link href={`/products?product=${product.id}`} className={`grid min-h-16 gap-2 rounded-control border border-hairline p-3 hover:bg-surface-card ${focusClass}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold">{product.name}</p>
                      <p className="break-all text-xs text-muted">{product.sku}</p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">{count.format(product.count)}</span>
                  </div>
                  <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-surface-card">
                    <span className="block h-full rounded-full bg-accent" style={{ width: `${product.count / productMax * 100}%` }} />
                  </span>
                </Link>
              </li>)}
            </ul> : <p className="text-sm text-muted">{insights ? "No products were shortlisted in this period." : "Product interest is unavailable."}</p>}
          </CardContent>
        </Card>

        {reviewCount > 0 && <Card className="flex flex-wrap items-center justify-between gap-2 p-3">
          <p className="px-1 text-sm">{count.format(reviewCount)} imported {reviewCount === 1 ? "product needs" : "products need"} review.</p>
          <Button size="sm" variant="outline" asChild><Link href="/catalogue?tab=review">Review products</Link></Button>
        </Card>}
      </div>
    </WorkspacePage>
  );
}
