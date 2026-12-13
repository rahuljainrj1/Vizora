
import { CustomerSessionShell } from "@/components/session/customer/customer-session-shell";
import { getCustomerSessionBundle } from "@/lib/session/customer-bundle";
import { ReadonlyCatalog } from "@/components/session/readonly-catalog";
import type { ReactNode } from "react";

export const dynamic = "force-dynamic";

export default async function SessionLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const resolved = await getCustomerSessionBundle(id);
  const sessionTitle = resolved.kind === "collaborative"
    ? resolved.bundle.session.title
    : resolved.bundle.catalog.cover_title ?? resolved.bundle.catalog.title;
  const showroom = resolved.bundle.vendor.business_name;

  return (
    <CustomerSessionShell
      sessionId={id}
      sessionTitle={sessionTitle}
      showroom={showroom}
      bundle={resolved.kind === "collaborative" ? resolved.bundle : null}
    >
      {resolved.kind === "readonly" ? <ReadonlyCatalog bundle={resolved.bundle} /> : children}
    </CustomerSessionShell>
  );
}
