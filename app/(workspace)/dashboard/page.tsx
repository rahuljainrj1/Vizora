import Link from "next/link";
import { WorkspacePage } from "@/components/app/workspace-page";
import { requireVendorPage } from "@/lib/supabase/auth";

export default async function DashboardPage() {
  const { client, vendor } = await requireVendorPage();
  const [active, review, sessions] = await Promise.all([
    client.from("products").select("id", { count: "exact" })
      .eq("vendor_id", vendor.id).eq("status", "active").limit(1),
    client.from("catalogue_candidates").select("id", { count: "exact" })
      .eq("vendor_id", vendor.id).in("status", ["draft", "pending_review"]).limit(1),
    client.from("sessions").select("id", { count: "exact" })
      .eq("vendor_id", vendor.id).eq("status", "active").limit(1),
  ]);
  const links = [
    { href: "/products", label: "Active products", result: active },
    { href: "/products?tab=review", label: "Catalogue reviews", result: review },
    { href: "/sessions", label: "Active customer sessions", result: sessions },
  ];
  const catalogueSetupPending = [active.error, review.error].some(error =>
    error && ["42P01", "42703", "PGRST205"].includes(error.code),
  );
  return <WorkspacePage eyebrow="Workspace" title="Dashboard" description={vendor.business_name}>
    {catalogueSetupPending ? (
      <p className="mb-4 border border-hairline bg-surface-soft p-4 text-sm text-body">
        Catalogue metrics will be available after the catalogue database migration is applied.
      </p>
    ) : null}
    <div className="grid gap-3 sm:grid-cols-3">
      {links.map(item => <Link key={item.href} href={item.href} className="border border-hairline bg-surface-soft p-5 hover:border-accent">
        <span className="block text-sm text-body">{item.label}</span>
        <span className="mt-2 block text-2xl font-semibold tabular-nums text-ink">{item.result.error || item.result.count === null ? "Unavailable" : item.result.count}</span>
      </Link>)}
    </div>
  </WorkspacePage>;
}
