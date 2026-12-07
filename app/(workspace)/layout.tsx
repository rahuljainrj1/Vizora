import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { CatalogueImportNotifications } from "@/components/catalogue/import-notifications";
import { QueryProvider } from "@/components/app/query-provider";
import { WorkspaceFrame } from "@/components/app/workspace-frame";
import { WorkspaceRoleProvider } from "@/components/app/workspace-role-context";
import { requireVendorPage } from "@/lib/supabase/auth";
import { normalizeWorkspaceRole, workspaceRoleCookie } from "@/lib/workspace-role";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const [{ vendor }, cookieStore] = await Promise.all([requireVendorPage(), cookies()]);
  const role = normalizeWorkspaceRole(cookieStore.get(workspaceRoleCookie)?.value);
  const theme = cookieStore.get("vizora-workspace-theme") ?? cookieStore.get("vizora-product-theme");

  return (
    <QueryProvider key={vendor.id} scope={vendor.id}>
      <WorkspaceRoleProvider initialRole={role}>
        <div className="workspace-shell min-h-screen bg-surface-soft text-ink has-[[data-catalogue-scroll]]:min-h-0">
          <a href="#workspace-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:border focus:border-hairline focus:bg-surface-soft focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-ink">
            Skip to workspace content
          </a>
          <WorkspaceFrame businessName={vendor.business_name || "My showroom"} userName={vendor.contact_name} initialDark={theme?.value === "dark"}>
            <CatalogueImportNotifications>{children}</CatalogueImportNotifications>
          </WorkspaceFrame>
        </div>
      </WorkspaceRoleProvider>
    </QueryProvider>
  );
}
