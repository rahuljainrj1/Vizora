import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { WorkspacePage } from "@/components/app/workspace-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getShowroomInsights } from "@/lib/supabase/showroom-insights";
import { requireVendorPage } from "@/lib/supabase/auth";

const format = new Intl.NumberFormat("en-IN");
const date = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function AnalyticsPage() {
  const context = await requireVendorPage();
  const now = new Date();
  const insights = await getShowroomInsights(context, 30, now).catch(() => null);
  const metrics = [
    ["Sessions started", insights?.started, "Started in the last 30 days"],
    ["Sessions viewed", insights?.viewed, "Unique sessions opened"],
    ["Sessions with interest", insights?.interested, "Shortlist, note or discussion"],
    ["Active sessions", insights?.active, "Currently open"],
  ] as const;
  const trend = insights?.trend ?? [];
  const peak = Math.max(1, ...trend.flatMap(bucket => [bucket.started, bucket.viewed]));
  const products = insights?.products ?? [];
  return (
    <WorkspacePage title="Analytics">
      <div className="mx-auto grid w-full max-w-[100rem] gap-4 px-4 py-6 md:px-7 lg:gap-5 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">Insights</p><h1 className="text-xl font-semibold tracking-tight">Analytics</h1><p className="mt-1 text-sm text-muted">Customer activity and product interest over the last 30 days.</p></div><Button asChild variant="outline"><Link href="/dashboard">Dashboard <ArrowUpRight size={14} aria-hidden="true" /></Link></Button></header>
        {!insights && <p role="alert" className="rounded-panel border border-danger/20 bg-danger-soft p-3 text-sm text-danger">Couldn’t load showroom analytics.</p>}
        <dl aria-label="Showroom analytics summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {metrics.map(([label, value, note]) => <Card key={label} className="min-w-0 p-4 sm:p-5"><dt className="text-xs font-medium text-muted">{label}</dt><dd className="mt-3 text-2xl font-semibold tabular-nums sm:text-3xl">{value === undefined ? "—" : format.format(value)}</dd><dd className="mt-1 text-xs text-muted">{note}</dd></Card>)}
        </dl>
        <div className="grid gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader className="border-b border-hairline p-4 sm:px-5 sm:py-4"><CardTitle className="text-sm">Session activity · 30 days</CardTitle></CardHeader>
            <CardContent className="p-4 sm:p-5">
              {trend.some(bucket => bucket.started || bucket.viewed) ? <>
                <div className="mb-4 flex gap-4 text-xs text-muted"><span className="inline-flex items-center gap-2"><i className="size-2 rounded-sm bg-ink/25"/>Started</span><span className="inline-flex items-center gap-2"><i className="size-2 rounded-sm bg-accent"/>Viewed</span></div>
                <ul aria-label="Daily session activity" className="flex h-48 items-end gap-1 border-b border-hairline bg-[repeating-linear-gradient(to_bottom,#e9e7e9_0_1px,transparent_1px_42px)]">
                  {trend.map((bucket, index) => <li key={bucket.date} title={`${date.format(new Date(`${bucket.date}T00:00:00Z`))}: ${bucket.started} started, ${bucket.viewed} viewed`} className="flex h-full min-w-0 flex-1 items-end justify-center gap-px">
                    <span className="sr-only">{date.format(new Date(`${bucket.date}T00:00:00Z`))}: {bucket.started} started, {bucket.viewed} viewed</span>
                    <i aria-hidden="true" className="w-[42%] rounded-t-sm bg-ink/25" style={{ height: `${Math.max(1, bucket.started / peak * 100)}%` }}/><i aria-hidden="true" className="w-[18%] rounded-t-sm bg-accent" style={{ height: `${Math.max(1, bucket.viewed / peak * 100)}%` }}/>
                    {index % 2 === 0 && <span className="sr-only">{bucket.date}</span>}
                  </li>)}
                </ul>
                <div className="mt-2 flex justify-between text-[10px] text-muted"><span>{trend[0] ? date.format(new Date(`${trend[0].date}T00:00:00Z`)) : ""}</span><span>{date.format(now)}</span></div>
              </> : <p className="text-sm text-muted">{insights ? "No sessions started or viewed in this period." : "Activity is unavailable."}</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-hairline p-4 sm:px-5 sm:py-4"><div><CardTitle className="text-sm">Most shortlisted products</CardTitle><p className="mt-1 text-xs text-muted">By customer sessions in this period</p></div><Button asChild variant="ghost" size="sm"><Link href="/products">Products <ArrowUpRight size={14} aria-hidden="true"/></Link></Button></CardHeader>
            <CardContent className="grid gap-4 p-4 sm:p-5">
              {products.length ? products.map((product, index) => <div key={product.id}><div className="mb-1.5 flex justify-between gap-3 text-xs"><Link className="min-w-0 truncate font-medium hover:underline" href={`/products?product=${product.id}`}>{product.name}</Link><span className="shrink-0 font-semibold tabular-nums">{format.format(product.count)}</span></div><div className="h-[7px] overflow-hidden rounded bg-surface-elevated"><div className={`h-full rounded ${index % 2 ? "bg-[#8a8581]" : "bg-[#c5dcd0]"}`} style={{ width: `${Math.max(5, product.count / Math.max(1, products[0]?.count ?? 1) * 100)}%` }}/></div></div>) : <p className="text-sm text-muted">{insights ? "No products were shortlisted in this period." : "Product interest is unavailable."}</p>}
              {insights && <Badge variant="outline" className="w-fit">Live showroom data</Badge>}
            </CardContent>
          </Card>
        </div>
      </div>
    </WorkspacePage>
  );
}
