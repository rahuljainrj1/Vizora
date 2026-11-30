import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/app/admin-nav";
import { WorkspaceRoleProvider } from "@/components/app/workspace-role-context";
import { requireVendorPage } from "@/lib/supabase/auth";
import { normalizeWorkspaceRole, workspaceRoleCookie } from "@/lib/workspace-role";

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const [{ vendor }, cookieStore] = await Promise.all([requireVendorPage(), cookies()]);
  const role = normalizeWorkspaceRole(cookieStore.get(workspaceRoleCookie)?.value);
  const theme = cookieStore.get("vizora-workspace-theme") ?? cookieStore.get("vizora-product-theme");

  return (
    <WorkspaceRoleProvider initialRole={role}>
      <div className="workspace-shell min-h-screen bg-surface-soft text-ink">
        <a href="#workspace-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-control focus:border focus:border-hairline focus:bg-surface-soft focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-ink">
          Skip to workspace content
        </a>
        <AdminNav businessName={vendor.business_name || "My showroom"} initialDark={theme?.value === "dark"} />
        <div className="lg:pl-56">
          <main id="workspace-main" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-[1440px] px-4 py-5 focus:outline-none sm:px-6 sm:py-6 xl:px-8">
            {children}
          </main>
        </div>
      </div>
    </WorkspaceRoleProvider>
  );
}
