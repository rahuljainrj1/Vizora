import { cookies } from "next/headers";
import { WorkspacePage } from "@/components/app/workspace-page";

import { normalizeWorkspaceRole, workspaceRoleCookie } from "@/lib/workspace-role";

export default async function DashboardLoading() {
  const role = normalizeWorkspaceRole((await cookies()).get(workspaceRoleCookie)?.value);
  const metricCount = role === "owner" ? 4 : 3;

  return (
    <WorkspacePage title="Dashboard" showHeader>
      <div role="status" className="grid gap-4">
        <span className="sr-only">Loading dashboard</span>
        <div aria-hidden="true" className="grid gap-4">
          <div className="grid gap-px border border-hairline bg-hairline sm:grid-flow-col sm:auto-cols-fr">
            {Array.from({ length: metricCount }, (_, index) => (
              <div key={index} className="space-y-3 bg-surface-card p-3 sm:p-4">
                <div className="h-3 w-24 max-w-full bg-hairline" />
                <div className="h-9 w-12 bg-hairline" />
              </div>
            ))}
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="border border-hairline bg-surface-card">
              <div className="flex h-14 items-center border-b border-hairline px-3">
                <div className="h-4 w-36 bg-hairline" />
              </div>
              <div className="border-b border-hairline bg-surface-soft px-3 py-3">
                <div className="h-3 w-24 bg-hairline" />
              </div>
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="grid h-15 grid-cols-[2fr_1fr_1fr] items-center gap-3 border-b border-hairline px-3 last:border-b-0">
                  <div className="h-4 w-3/4 bg-hairline" />
                  <div className="h-3 w-3/4 bg-hairline" />
                  <div className="h-3 w-3/4 bg-hairline" />
                </div>
              ))}
            </div>
            <div className="border border-hairline bg-surface-card">
              <div className="flex h-14 items-center border-b border-hairline px-3">
                <div className="h-4 w-28 bg-hairline" />
              </div>
              {Array.from({ length: metricCount }, (_, index) => (
                <div key={index} className="flex h-11 items-center justify-between gap-3 border-b border-hairline px-3 last:border-b-0">
                  <div className="h-3 w-24 bg-hairline" />
                  <div className="h-3 w-14 bg-hairline" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </WorkspacePage>
  );
}
