import { getAppUrl } from "@/lib/supabase/server";
import { WorkspacePage } from "@/components/app/workspace-page";
import { SessionsDashboard } from "@/components/sessions/sessions-dashboard";

export default function SessionsPage() {
  return (
    <WorkspacePage
      eyebrow="Workspace"
      title="Sessions"
      description="Track customer selections, activity, and showroom follow-up."
    >
      <SessionsDashboardServer />
    </WorkspacePage>
  );
}

async function SessionsDashboardServer() {
  return <SessionsDashboard appUrl={getAppUrl()} />;
}
