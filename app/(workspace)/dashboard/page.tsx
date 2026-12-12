import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getOnboarding } from "@/lib/onboarding/server";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { WorkspacePage } from "@/components/app/workspace-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { type InsightDays } from "@/lib/showroom-insights";
import { requireVendorPage } from "@/lib/supabase/auth";
import { getShowroomInsights } from "@/lib/supabase/showroom-insights";
import { normalizeWorkspaceRole, workspaceRoleCookie } from "@/lib/workspace-role";
import styles from "./dashboard.module.css";

const count = new Intl.NumberFormat("en-IN");
const date = new Intl.DateTimeFormat("en-IN", { month: "short", day: "numeric", timeZone: "UTC" });
const sessionsHref = "/sessions?status=all";
const dayLabel = (value: string) => date.format(new Date(value + "T00:00:00Z"));
const focusClass = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const [context, params, cookieStore] = await Promise.all([requireVendorPage(), searchParams, cookies()]);
  const onboarding = await getOnboarding(context);
  if (onboarding && onboarding.status !== "completed") redirect("/onboarding");
  const requestedDays = Number(params.days);
  const days: InsightDays = requestedDays === 7 || requestedDays === 90 ? requestedDays : 30;
  const owner = normalizeWorkspaceRole(cookieStore.get(workspaceRoleCookie)?.value) === "owner";
  const now = new Date();
  const { data: recentSessionsData, error: sessionsError } = await context.client.from("sessions")
    .select("id,title,customer_name,status,created_at,updated_at,last_opened_at,open_count")
    .eq("vendor_id", context.vendor.id).order("updated_at", { ascending: false }).limit(5);
  const recentSessions = recentSessionsData ?? [];
  if (onboarding && !sessionsError && !recentSessions.length) {
    return <WorkspacePage title="Dashboard">
      <div className="vizora-page vizora-page-flow [--vizora-page-limit:var(--vizora-reading-max)]">
        <div>
          <h2 className="text-h1 font-semibold tracking-tight">Welcome to {context.vendor.business_name}</h2>
          <p className="mt-2 text-detail text-body">Start a customer session to create and share your first product selection.</p>
        </div>
        <Card className="grid gap-4 p-(--vizora-card-padding)">
          <div><CardTitle>Your first customer visit</CardTitle><CardDescription className="mt-1">Add the customer’s details and choose products for their selection.</CardDescription></div>
          <div className="flex flex-wrap gap-3">
            <Button asChild><Link href="/sessions/create">Add my first customer <ArrowRight size={16} aria-hidden /></Link></Button>
            <Button variant="outline" asChild><Link href="/catalogue?tab=documents">Manage catalogue</Link></Button>
          </div>
        </Card>
      </div>
    </WorkspacePage>;
  }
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
  const followUps = insights?.followUps ?? [];
  const urgentFollowUps = followUps.filter(item => item.priority <= 1).slice(0, 4);
  const recentActivity = [...recentSessions].sort((a, b) =>
    Date.parse(b.updated_at) - Date.parse(a.updated_at),
  ).slice(0, 4);

  return (
    <WorkspacePage title="Dashboard">
      <div className={`vizora-page vizora-dashboard-page ${styles.dashboard}`}>
        {!insights && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-panel border border-danger/20 bg-danger-soft p-3 text-detail text-danger">
          <p>Couldn’t load showroom activity.</p>
          <Button asChild size="sm" variant="outline"><a href={days === 30 ? "/dashboard" : `/dashboard?days=${days}`}>Retry</a></Button>
        </div>}

        <dl aria-label="Sales activity summary" className={styles.metrics}>
          {metrics.map(item => <Card key={item.label} className={styles.metricCard}>
            <dt className={styles.metricLabel}>{item.label}</dt>
            <dd className={styles.metricValue}>{item.value === undefined ? "—" : count.format(item.value)}</dd>
            <dd className={styles.metricContext}>{item.context}</dd>
          </Card>)}
        </dl>

        <div className={styles.overview}>
          <Card className={styles.chartCard}>
            <CardHeader className={styles.cardHeader}>
              <div><CardTitle className={styles.cardTitle}>Session activity</CardTitle><CardDescription className={styles.cardDescription}>{days === 7 ? "Daily" : days === 30 ? "Every three days" : "Weekly"} · Last {days} days</CardDescription></div>
              <div className={styles.periods} aria-label="Reporting period">
                {[7, 30, 90].map(period => <Link key={period} href={period === 30 ? "/dashboard" : `/dashboard?days=${period}`} scroll={false} aria-current={days === period ? "page" : undefined} className={days === period ? styles.periodActive : styles.period}>{period}d</Link>)}
              </div>
            </CardHeader>
            <CardContent className={styles.chartContent}>
              {hasTrend ? <>
                <div className={styles.chartSummary}><span>Sessions started</span><strong>{count.format(insights?.started ?? 0)}</strong><div className={styles.legend}><span><i /> Started</span><span><i /> Viewed</span></div></div>
                <ul aria-label="Session activity over time" className={styles.chart}>
                  {trend.map(bucket => <li key={bucket.date} title={`${dayLabel(bucket.date)} · ${bucket.started} started · ${bucket.viewed} viewed`}>
                    <span className="sr-only">{dayLabel(bucket.date)}, {bucket.started} started, {bucket.viewed} viewed</span>
                    <span className={styles.barPair}><i style={{ height: `${Math.max(2, bucket.started / trendMax * 100)}%` }} /><i style={{ height: `${Math.max(2, bucket.viewed / trendMax * 100)}%` }} /></span>
                    <small>{trend.length <= 10 || trend.indexOf(bucket) % Math.ceil(trend.length / 10) === 0 ? dayLabel(bucket.date) : ""}</small>
                  </li>)}
                </ul>
              </> : <p className={styles.empty}>{insights ? "No sessions started or viewed in this period." : "Session activity is unavailable."}</p>}
            </CardContent>
          </Card>

          <Card className={styles.lowerCard}>
            <CardHeader className={styles.lowerHeader}>
              <div className="flex min-w-0 items-center gap-2"><CardTitle>Attention Required</CardTitle>{urgentFollowUps.length > 0 && <span className={styles.count}>{count.format(urgentFollowUps.length)}</span>}</div>
              <Button asChild size="sm" variant="link" className="shrink-0 px-2"><Link href={sessionsHref}>All sessions <ArrowUpRight size={14} aria-hidden="true" /></Link></Button>
            </CardHeader>
            {urgentFollowUps.length ? <ul className={styles.compactList}>{urgentFollowUps.map(({ session, status, priority }) => <li key={session.id}><Link className={`${styles.compactRow} ${focusClass}`} href={`${sessionsHref}&session=${session.id}`}><span><strong>{session.customer_name || session.title}</strong><small>{status}</small></span><Badge variant={priority === 0 ? "accent" : "outline"}>{priority === 0 ? "Note" : "Shortlisted"}</Badge><ArrowRight size={14} aria-hidden="true" /></Link></li>)}</ul> : <CardContent className={styles.lowerEmpty}>{insights ? "No customer signals need attention." : "Follow-up activity is unavailable."}</CardContent>}
          </Card>
        </div>

        <div className={styles.lowerSections}>
          <Card className={styles.lowerCard}>
            <CardHeader className={styles.lowerHeader}>
              <div className="flex items-center gap-2"><CardTitle>Recent Sessions</CardTitle>{recentSessions.length > 0 && <span className={styles.count}>{count.format(recentSessions.length)}</span>}</div>
              <Button asChild size="sm" variant="link" className="px-2"><Link href={sessionsHref}>View all <ArrowUpRight size={14} aria-hidden="true" /></Link></Button>
            </CardHeader>
            {recentSessions.length ? <ul className={styles.sessionList}>
              {recentSessions.map(session => <li key={session.id}>
                <Link href={`${sessionsHref}&session=${session.id}`} className={`${styles.sessionRow} ${focusClass}`}>
                  <span className={styles.sessionIdentity}><strong>{session.customer_name || session.title}</strong>{session.customer_name && <small>{session.title}</small>}</span>
                  <span className={styles.sessionStat}>{session.open_count} {session.open_count === 1 ? "view" : "views"}</span>
                  <Badge variant={session.status === "active" ? "accent" : "outline"}>{session.status}</Badge>
                  <time dateTime={session.updated_at}>{dayLabel(session.updated_at.slice(0, 10))}</time>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </li>)}
            </ul> : <CardContent className={styles.lowerEmpty}>No sessions have been created yet.</CardContent>}
          </Card>

          <Card className={styles.lowerCard}>
            <CardHeader className={styles.lowerHeader}><CardTitle>Team Activity</CardTitle></CardHeader>
            {recentActivity.length ? <ul className={styles.compactList}>{recentActivity.map(session => <li key={session.id}><Link className={`${styles.compactRow} ${focusClass}`} href={`${sessionsHref}&session=${session.id}`}><span><strong>{session.customer_name || session.title}</strong><small>{session.status === "active" ? "Session updated" : "Session archived"} · {dayLabel(session.updated_at.slice(0, 10))}</small></span><ArrowRight size={14} aria-hidden="true" /></Link></li>)}</ul> : <CardContent className={styles.lowerEmpty}>Recent team activity will appear here.</CardContent>}
          </Card>
        </div>

        {reviewCount > 0 && <Card className="flex flex-wrap items-center justify-between gap-2 p-3">
          <p className="px-1 text-detail">{count.format(reviewCount)} imported {reviewCount === 1 ? "product needs" : "products need"} review.</p>
          <Button size="sm" variant="outline" asChild><Link href="/catalogue?tab=review">Review products</Link></Button>
        </Card>}
      </div>
    </WorkspacePage>
  );
}