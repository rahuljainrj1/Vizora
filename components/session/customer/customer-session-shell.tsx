"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { CollaborativeSessionBundle } from "@/lib/types";
import { CollaborativeSessionView } from "@/components/session/collaborative-session-view";
import { SessionToolbar } from "@/components/session/session-toolbar";

export function CustomerSessionShell({
  sessionId,
  sessionTitle,
  showroom,
  bundle,
  children,
}: {
  sessionId: string;
  sessionTitle: string;
  showroom: string;
  bundle: CollaborativeSessionBundle | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const tab = pathname.split("/").at(-1);
  const customerTab = tab === "estimates" || tab === "shortlist" || tab === "compare" || tab === "notes"
    ? tab
    : "products";
  return (
    <div className="min-h-screen bg-[#fafafa] text-[#292826]">
      <SessionToolbar
        sessionId={sessionId}
        sessionTitle={sessionTitle}
        showroom={showroom}
        customerName={bundle?.session.customer_name ?? undefined}
        viewerCount={bundle?.viewerCount ?? 0}
        share={Boolean(bundle)}
        canRequestEstimate={bundle?.canRequestEstimate}
      />
      {bundle ? <CollaborativeSessionView bundle={bundle} customerTab={customerTab} /> : children}
    </div>
  );
}
