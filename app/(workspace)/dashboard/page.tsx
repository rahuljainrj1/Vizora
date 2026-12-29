import { isRailingShowroom } from "@/lib/showroom";
import { currentQuotes, salesAction, actionHref } from "@/lib/sales-action";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getOnboarding } from "@/lib/onboarding/server";
import { ArrowRight } from "lucide-react";
import { WorkspacePage } from "@/components/app/workspace-page";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { insightStart, type InsightDays } from "@/lib/showroom-insights";
import { requireWorkspaceMemberPage } from "@/lib/supabase/auth";
import { openWorkMetrics, ownerMetrics, salesMetrics, pendingOrders, pendingRevisions } from "@/lib/owner-metrics";
import { OwnerBrief, OwnerSummary } from "./owner-summary";
import { PendingOrders } from "./pending-orders";
import { getOwnerPricingRequests, getWorkspaceQuotes, getOwnerDocuments, getShowroomInsights } from "@/lib/supabase/showroom-insights";
import { normalizeWorkspaceRole, workspaceRoleCookie } from "@/lib/workspace-role";
import { Scheduled } from "./scheduled";
import { FollowUps } from "./follow-ups";
import styles from "./dashboard.module.css";

const count = new Intl.NumberFormat("en-IN");
const date = new Intl.DateTimeFormat("en-IN", { month: "short", day: "numeric", timeZone: "UTC" });
const sessionsHref = "/sessions?status=all";
const dayLabel = (value: string) => date.format(new Date(value + "T00:00:00Z"));
const focusClass = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const [context, params, cookieStore] = await Promise.all([requireWorkspaceMemberPage(), searchParams, cookies()]);
  const railing = isRailingShowroom(context.vendor.business_category);
  const onboarding = context.access === "sales" ? null : await getOnboarding(context);
  if (onboarding && onboarding.status !== "completed") redirect("/onboarding");
  const requestedDays = Number(params.days);
  const days: InsightDays = requestedDays === 7 || requestedDays === 90 ? requestedDays : 30;
  const owner = context.access !== "sales" && normalizeWorkspaceRole(cookieStore.get(workspaceRoleCookie)?.value) === "owner";
  const now = new Date();
  const { data: recentSessionsData, error: sessionsError } = await context.client.from("sessions")
    .select("id,title,customer_name,status,created_at,updated_at,last_opened_at,open_count")
    .eq("vendor_id", context.vendor.id).order("updated_at", { ascending: false }).limit(5);
  const recentSessions = recentSessionsData ?? [];
  if (!sessionsError && !recentSessions.length) {
    return <WorkspacePage title="Dashboard">
      <div className="vizora-page vizora-page-flow [--vizora-page-limit:var(--vizora-reading-max)]">
        <div>
          <h2 className="text-h1 font-semibold tracking-tight">Welcome to {context.vendor.business_name}</h2>
          <p className="mt-2 text-detail text-body">{railing ? "Choose a railing system, handrails and fittings for your first customer." : "Start a customer session to create and share your first product selection."}</p>
        </div>
        <Card className="grid gap-4 p-(--vizora-card-padding)">
          <div><CardTitle>Your first customer visit</CardTitle><CardDescription className="mt-1">Add the customer’s details and choose products for their selection.</CardDescription></div>
          <div className="flex flex-wrap gap-3">
            <Button asChild><Link href="/sessions?create=1">Add my first customer</Link></Button>
            {owner && <Button variant="outline" asChild><Link href="/catalogue?tab=documents">Manage catalogue</Link></Button>}
          </div>
        </Card>
      </div>
    </WorkspacePage>;
  }
  const [insights, review, documents, estimates, requests] = await Promise.all([
    getShowroomInsights(context, days, now, owner).catch(() => null),
    owner ? context.client.from("catalogue_candidates").select("id", { count: "exact", head: true })
      .eq("vendor_id", context.vendor.id).eq("status", "pending_review") : null,
    owner ? getOwnerDocuments(context).catch(() => null) : null,
    getWorkspaceQuotes(context).catch(() => null),
    owner ? getOwnerPricingRequests(context).catch(() => null) : null,
  ]);
  const latest = currentQuotes(estimates ?? []);
  const signals = new Map(insights?.followUps.map(item => [item.session.id, item]));
  const actions = new Map(insights?.sessions.map(session => [
    session.id, salesAction(session, signals.get(session.id), latest.get(session.id)),
  ]));
  const actionBySession = Object.fromEntries(actions);
  const pending = insights && estimates ? pendingOrders(insights.sessions, estimates) : null;
  const revisions = insights && estimates ? pendingRevisions(insights.sessions, estimates) : null;
  const pendingIds = new Set(pending?.rows.map(row => row.estimateId));
  for (const id of revisions?.handledIds ?? []) pendingIds.add(id);
  const sales = owner && insights?.sessions.some(s => s.sale_version !== undefined)
    ? salesMetrics(insights.sessions, insightStart(days, now), now, days) : null;
  const summary = insights && estimates && documents ? ownerMetrics(insights.sessions, insights.shortlisted, estimates, documents, days) : null;
  const reviewCount = review && !review.error ? review.count ?? 0 : 0;
  const metrics = [
    { label: "Sessions started", value: insights?.started, context: `Last ${days} days` },
    { label: "Sessions viewed", value: insights?.viewed, context: "Unique sessions opened" },
    { label: "Customer interest", value: insights?.interested, context: "Shortlist, note or discussion" },
    { label: "Active sessions", value: insights?.active, context: "All open sessions" },
  ];
  const trend = insights?.trend ?? [];
  const trendMax = trend.reduce((peak, item) => Math.max(peak, item.started, item.viewed), 1);
  const hasTrend = trend.some(item => item.started || item.viewed);
  return (
    <WorkspacePage title="Dashboard">
      <div className={`vizora-page vizora-dashboard-page ${styles.dashboard}`}>
        {railing && <nav aria-label="Railing showroom" className="flex flex-wrap gap-x-5 gap-y-2 text-detail font-medium text-accent">
          <Link className="hover:underline" href="/products">Railing products</Link>
          <Link className="hover:underline" href="/design-studio/v2">Plan a railing</Link>
          <Link className="hover:underline" href="/estimates">Review estimates</Link>
        </nav>}
        {!insights && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-panel border border-danger/20 bg-danger-soft p-3 text-detail text-danger">
          <p>Couldn’t load showroom activity.</p>
          <Button asChild size="sm" variant="outline"><a href={days === 30 ? "/dashboard" : `/dashboard?days=${days}`}>Retry</a></Button>
        </div>}

        {owner && insights && estimates && pending && revisions ?
          <OwnerBrief key={context.vendor.id} days={days} sales={sales} pipeline={summary}
            work={openWorkMetrics(insights.sessions, estimates, requests, pending, revisions)}
            actions={actionBySession} />
          : sales && <OwnerSummary name="Sales outcomes" metrics={sales} />}
        {owner && insights && estimates && !summary && <p role="alert" className="text-detail text-danger">Estimate totals unavailable. <Link href="/estimates" className="underline">Open estimates</Link></p>}
        {!owner && <dl aria-label="Sales activity summary" className={styles.metrics}>
          {metrics.map(item => <Card key={item.label} className={styles.metricCard}>
            <dt className={styles.metricLabel}>{item.label}</dt>
            <dd className={styles.metricValue}>{item.value === undefined ? "—" : count.format(item.value)}</dd>
            <dd className={styles.metricContext}>{item.context}</dd>
          </Card>)}
        </dl>}

        {pending && revisions && <PendingOrders revisions={revisions.rows} key={`pending-orders-${context.vendor.id}`} report={pending} vendorId={context.vendor.id} />}
        {insights && !pending && <p role="alert" className="text-detail text-danger">Couldn’t load estimate responses. Refresh to retry.</p>}
        <Scheduled actions={actionBySession} />
        {insights && <div className={owner ? styles.overview : "min-w-0"}>
          <FollowUps key={context.vendor.id + days} items={insights.followUps.flatMap(item => {
            const action = actions.get(item.session.id);
            if (!action || (item.estimateId && pendingIds.has(item.estimateId))) return [];
            return [{ ...item, action }];
          })} />
          {owner && <Card className={styles.lowerCard}>
            <CardHeader className={styles.lowerHeader}>
              <div><CardTitle>Most shortlisted</CardTitle>
                <CardDescription>By session · Last {days} days</CardDescription>
              </div>
            </CardHeader>
            {insights.products.length ? <ol className={styles.compactList}>
              {insights.products.map((product, index) => <li className={styles.product} key={product.id}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className={styles.rank}>{index + 1}</span>
                  <strong className="min-w-0 flex-1 truncate" title={product.name}>{product.name}</strong>
                  <span className="font-semibold tabular-nums">{count.format(product.count)}</span>
                </div>
                <div className={styles.track}><span style={{width: `${100 * product.count / insights.products[0].count}%`}} /></div>
              </li>)}
            </ol> : <p className={styles.lowerEmpty}>No products shortlisted in this period.</p>}
            <Button asChild variant="link"><Link href="/analytics">30-day analytics</Link></Button>
          </Card>}
        </div>}

        <div className={styles.lowerSections}>
          <Card className={styles.lowerCard}>
            <CardHeader className={styles.lowerHeader}>
              <div className="flex items-center gap-2"><CardTitle>Recent sessions</CardTitle>{recentSessions.length > 0 && <span className={styles.count}>{count.format(recentSessions.length)}</span>}</div>
              <Button asChild size="sm" variant="link" className="px-2"><Link href={sessionsHref}>View all</Link></Button>
            </CardHeader>
            {recentSessions.length ? <ul className={styles.sessionList}>
              {recentSessions.map(session => {
                const action = actions.get(session.id);
                return <li key={session.id}>
                <Link href={action ? actionHref(session.id, action) : `${sessionsHref}&session=${session.id}`} className={`${styles.sessionRow} ${focusClass}`}>
                  <span className={styles.sessionIdentity}><strong>{session.customer_name || session.title}</strong>{action ? <small>{action.copyLink ? "Share link" : action.label} · {action.reason}</small> : session.customer_name && <small>{session.title}</small>}</span>
                  <span className={styles.sessionStat}>{session.open_count} {session.open_count === 1 ? "view" : "views"}</span>
                  <span className={styles.sessionStatus}>{session.status}</span>
                  <time dateTime={session.updated_at}>{dayLabel(session.updated_at.slice(0, 10))}</time>
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </li>; })}
            </ul> : <CardContent className={styles.lowerEmpty}>Recent sessions are unavailable.</CardContent>}
          </Card>
          <Card className={styles.chartCard}>
            <CardHeader className={styles.cardHeader}>
              <div><CardTitle className={styles.cardTitle}>Session activity</CardTitle><CardDescription className={styles.cardDescription}>{days === 7 ? "Daily" : days === 30 ? "Every three days" : "Weekly"} · Last {days} days</CardDescription></div>

            </CardHeader>
            <CardContent className={styles.chartContent}>
              {hasTrend ? <>
                <div className={styles.chartSummary}><div className={styles.legend}><span><i /> Started</span><span><i /> Viewed</span></div></div>
                <ul aria-label="Session activity over time" className={styles.chart}>
                  {trend.map(bucket => <li key={bucket.date} title={`${dayLabel(bucket.date)} · ${bucket.started} started · ${bucket.viewed} viewed`}>
                    <span className="sr-only">{dayLabel(bucket.date)}, {bucket.started} started, {bucket.viewed} viewed</span>
                    <span className={styles.barPair}><i style={{ height: `${bucket.started / trendMax * 100}%` }} /><i style={{ height: `${bucket.viewed / trendMax * 100}%` }} /></span>
                    <small>{trend.length <= 10 || trend.indexOf(bucket) % Math.ceil(trend.length / 10) === 0 ? dayLabel(bucket.date) : ""}</small>
                  </li>)}
                </ul>
              </> : <p className={styles.empty}>{insights ? "No sessions started or viewed in this period." : "Session activity is unavailable."}</p>}
            </CardContent>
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