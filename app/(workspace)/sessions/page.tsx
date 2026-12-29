import { SessionCreateWorkspace } from "@/components/sessions/session-create-workspace";
import { getAppUrl } from "@/lib/supabase/server";
import { WorkspacePage } from "@/components/app/workspace-page";
import { SessionsDashboard } from "@/components/sessions/sessions-dashboard";

export default async function SessionsPage({ searchParams }: {
  searchParams: Promise<{ create?: string | string[]; catalog?: string | string[]; status?: string | string[]; session?: string | string[]; tab?: string | string[] }>;
}) {
  const { status, session, tab, create, catalog } = await searchParams;
  if (create === "1") {
    const catalogId = typeof catalog === "string" ? catalog : undefined;
    return <WorkspacePage title="Create session">
      <SessionCreateWorkspace key={catalogId} initialCatalogId={catalogId} />
    </WorkspacePage>;
  }
  const initialTab = tab === "customer" || tab === "activity" || tab === "estimates" ? tab : "overview";
  const initialStatus = status === "all" ? "all" : "active";
  const initialSessionId = typeof session === "string" ? session : undefined;

  return (
    <WorkspacePage title="Customer sessions">
      <SessionsDashboard
        key={`${initialStatus}:${initialSessionId ?? ""}:${initialTab}`}
        appUrl={getAppUrl()}
        initialStatus={initialStatus}
        initialSessionId={initialSessionId}
        initialTab={initialTab}
      />
    </WorkspacePage>
  );
}
