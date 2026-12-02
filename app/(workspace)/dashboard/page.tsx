import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { WorkspacePage } from "@/components/app/workspace-page";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireVendorPage } from "@/lib/supabase/auth";
import { normalizeWorkspaceRole, workspaceRoleCookie } from "@/lib/workspace-role";

const labelClass = "text-xs uppercase tracking-wide text-muted";
const focusClass = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent";
const actionClass = `inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-accent underline-offset-4 hover:underline ${focusClass}`;
const panelHeadingClass = "flex min-h-14 items-center justify-between gap-2 border-b border-hairline px-3";
// GET preserves PostgREST error codes needed to distinguish incomplete setup.
const countOptions = { count: "exact" } as const;
const missingSchemaCodes = new Set(["42P01", "42703", "PGRST205"]);
const numberFormat = new Intl.NumberFormat("en");
const dateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const reviewHref = "/catalogue?tab=review";
const sessionsHref = "/sessions?status=all";

type CountResult = {
  count: number | null;
  error: { code: string } | null;
};

function displayCount(result: CountResult) {
  if (result.error) return "Unavailable";
  return result.count === null ? "—" : numberFormat.format(result.count);
}

export default async function DashboardPage() {
  const [{ client, vendor }, cookieStore] = await Promise.all([requireVendorPage(), cookies()]);
  const owner = normalizeWorkspaceRole(cookieStore.get(workspaceRoleCookie)?.value) === "owner";
  const [active, review, sessions, shared, recent] = await Promise.all([
    client.from("products").select("id", countOptions)
      .eq("vendor_id", vendor.id).eq("status", "active").limit(1),
    owner
      ? client.from("catalogue_candidates").select("id", countOptions)
        .eq("vendor_id", vendor.id).eq("status", "pending_review").limit(1)
      : null,
    client.from("sessions").select("id", countOptions)
      .eq("vendor_id", vendor.id).eq("status", "active").limit(1),
    client.from("catalogs").select("id", countOptions).eq("vendor_id", vendor.id).limit(1),
    client.from("sessions").select("id,title,customer_name,status,updated_at")
      .eq("vendor_id", vendor.id).order("updated_at", { ascending: false }).order("id").limit(5),
  ]);

  const metrics = [
    { href: "/products", label: "Active products", result: active },
    { href: "/sessions", label: "Active customer sessions", result: sessions },
    { href: "/catalogue", label: "Saved catalogues", result: shared },
  ];
  if (review) metrics.push({ href: reviewHref, label: "Catalogue reviews", result: review });

  const setupPending = owner && [active.error, review?.error].some(
    error => error && missingSchemaCodes.has(error.code),
  );
  const reviewCount = review && !review.error ? review.count : null;
  const attention = setupPending
    ? { message: "Catalogue setup is incomplete.", href: "/catalogue?tab=documents", label: "Open PDF imports" }
    : reviewCount !== null && reviewCount > 0
      ? {
          message: `${numberFormat.format(reviewCount)} ${reviewCount === 1 ? "product needs" : "products need"} review.`,
          href: reviewHref,
          label: "Review products",
        }
      : null;
  const catalogueStatus = setupPending ? "Setup incomplete"
    : active.error ? "Unavailable"
      : active.count === null ? "—"
        : active.count > 0 ? "Active" : "No active products";
  const rows = recent.error ? null : recent.data;
  const hasRows = Boolean(rows?.length);

  return (
    <WorkspacePage title="Dashboard" showHeader>
      <div className="grid gap-4 text-sm text-body">
        {attention && (
          <section aria-label="Needs attention" className="flex min-w-0 items-center justify-between gap-2 border border-hairline border-l-accent bg-surface-card px-3">
            <p className="py-2 text-ink">{attention.message}</p>
            <Link href={attention.href} className={actionClass}>
              {attention.label} <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </section>
        )}

        <section aria-labelledby="dashboard-kpis">
          <h2 id="dashboard-kpis" className="sr-only">Showroom metrics</h2>
          <dl className="grid gap-px border border-hairline bg-hairline sm:grid-flow-col sm:auto-cols-fr">
            {metrics.map(({ href, label, result }) => (
              <div key={href} className="relative min-w-0 bg-surface-card p-3 sm:p-4">
                <dt className={labelClass}>
                  <Link href={href} className={`after:absolute after:inset-0 hover:text-ink ${focusClass} focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent`}>
                    {label}
                    <ArrowUpRight className="ms-1 inline size-3" aria-hidden="true" />
                  </Link>
                </dt>
                <dd className={`mt-1 font-semibold text-ink tabular-nums ${result.error ? "text-sm leading-9" : "text-3xl"}`}>
                  {displayCount(result)}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <section aria-labelledby="dashboard-recent" className="min-w-0 border border-hairline bg-surface-card">
            <div className={panelHeadingClass}>
              <h2 id="dashboard-recent" className="font-semibold text-ink">Recent customer sessions</h2>
              {hasRows && <Link href={sessionsHref} className={actionClass}>View all <ArrowUpRight className="size-3.5" aria-hidden="true" /></Link>}
            </div>
            {hasRows && rows ? (
              <Table className="table-fixed">
                <TableHeader className="bg-surface-soft">
                  <TableRow>
                    <TableHead scope="col" className={`w-1/2 ${labelClass}`}>Session</TableHead>
                    <TableHead scope="col" className={`w-[22%] px-1 ${labelClass}`}>Status</TableHead>
                    <TableHead scope="col" className={`px-1 ${labelClass}`}>Updated</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map(session => (
                    <TableRow key={session.id}>
                      <TableCell className="p-0">
                        <Link href={`${sessionsHref}&session=${session.id}`} className={`flex min-h-11 flex-col justify-center px-3 py-2 hover:bg-surface-soft ${focusClass}`}>
                          <span className="wrap-anywhere font-medium text-ink">{session.title}</span>
                          {session.customer_name && <span className="wrap-anywhere text-xs text-muted">{session.customer_name}</span>}
                        </Link>
                      </TableCell>
                      <TableCell className="px-1 text-xs capitalize">{session.status}</TableCell>
                      <TableCell className="px-1 text-xs text-muted tabular-nums">
                        <time dateTime={session.updated_at}>{dateFormat.format(new Date(session.updated_at))}</time>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="flex items-center justify-between gap-2 px-3">
                <p className="py-2">{rows ? "No customer sessions yet." : "Recent customer sessions unavailable."}</p>
                <Link href={rows ? "/sessions/create" : sessionsHref} className={actionClass}>
                  {rows ? "Create session" : "View sessions"}
                </Link>
              </div>
            )}
          </section>

          <section aria-labelledby="dashboard-showroom" className="min-w-0 border border-hairline bg-surface-card">
            <div className={panelHeadingClass}>
              <h2 id="dashboard-showroom" className="font-semibold text-ink">Showroom details</h2>
            </div>
            <dl className="divide-y divide-hairline">
              {[
                ["Business name", vendor.business_name || "—"],
                ["Catalogue status", catalogueStatus],
                ...(review ? [["Review queue", displayCount(review)]] : []),
                ["Shared catalogues", displayCount(shared)],
              ].map(([label, value]) => (
                <div key={label} className="grid min-h-11 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 px-3 py-2">
                  <dt className={labelClass}>{label}</dt>
                  <dd className="wrap-anywhere text-right font-medium text-ink tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </WorkspacePage>
  );
}
