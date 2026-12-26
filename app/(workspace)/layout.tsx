import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { CatalogueImportNotifications } from "@/components/catalogue/import-notifications";
import { ReminderProvider } from "@/components/app/reminders";
import { QueryProvider } from "@/components/app/query-provider";
import { WorkspaceFrame } from "@/components/app/workspace-frame";
import { WorkspaceRoleProvider } from "@/components/app/workspace-role-context";
import { requireWorkspaceMemberPage } from "@/lib/supabase/auth";
import { isSalesWorkspacePath, normalizeWorkspaceRole, workspaceRoleCookie } from "@/lib/workspace-role";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const [{ vendor, access }, cookieStore, requestHeaders] = await Promise.all([requireWorkspaceMemberPage(), cookies(), headers()]);
  const salesMember = access === "sales";
  const pathname = requestHeaders.get("x-vizora-destination")?.split("?")[0] ?? "";
  if (salesMember && !isSalesWorkspacePath(pathname)) redirect("/sessions");
  const role = salesMember ? "sales" : normalizeWorkspaceRole(cookieStore.get(workspaceRoleCookie)?.value);
  const theme = cookieStore.get("vizora-workspace-theme") ?? cookieStore.get("vizora-product-theme");

  return (
    <QueryProvider key={`${vendor.id}:${access}`} scope={vendor.id} access={access}>
      <WorkspaceRoleProvider initialRole={role} salesMember={salesMember}>
        <div className="workspace-shell min-h-screen bg-surface-soft text-ink has-[[data-catalogue-scroll]]:min-h-0">
          <a href="#workspace-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:border focus:border-hairline focus:bg-surface-soft focus:px-4 focus:py-3 focus:text-detail focus:font-semibold focus:text-ink">
            Skip to workspace content
          </a>
          <ReminderProvider>
            <WorkspaceFrame businessName={vendor.business_name || "My showroom"} userName={vendor.contact_name} initialDark={theme?.value === "dark"}>
              <CatalogueImportNotifications>{children}</CatalogueImportNotifications>
            </WorkspaceFrame>
          </ReminderProvider>
        </div>
      </WorkspaceRoleProvider>
    </QueryProvider>
  );
}
