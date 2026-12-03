import { getAppUrl } from "@/lib/supabase/server";
import { WorkspacePage } from "@/components/app/workspace-page";
import { SessionsDashboard } from "@/components/sessions/sessions-dashboard";

export default async function SessionsPage({ searchParams }: {
  searchParams: Promise<{ status?: string | string[]; session?: string | string[] }>;
}) {
  const { status, session } = await searchParams;
  const initialStatus = status === "all" ? "all" : "active";
  const initialSessionId = typeof session === "string" ? session : undefined;

  return (
    <WorkspacePage title="Customer sessions">
      <SessionsDashboard
        key={`${initialStatus}:${initialSessionId ?? ""}`}
        appUrl={getAppUrl()}
        initialStatus={initialStatus}
        initialSessionId={initialSessionId}
      />
    </WorkspacePage>
  );
}
