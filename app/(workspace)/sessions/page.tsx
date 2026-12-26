import { getAppUrl } from "@/lib/supabase/server";
import { WorkspacePage } from "@/components/app/workspace-page";
import { SessionsDashboard } from "@/components/sessions/sessions-dashboard";

export default async function SessionsPage({ searchParams }: {
  searchParams: Promise<{ status?: string | string[]; session?: string | string[]; tab?: string | string[] }>;
}) {
  const { status, session, tab } = await searchParams;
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
