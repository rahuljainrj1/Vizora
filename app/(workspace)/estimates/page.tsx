import { WorkspacePage } from "@/components/app/workspace-page";
import { EstimatesDashboard } from "@/components/estimates/estimates-dashboard";
import { listWorkspaceEstimates } from "@/lib/estimates/service";
import { requireVendorPage } from "@/lib/supabase/auth";

export default async function EstimatesPage() {
  const context = await requireVendorPage();
  const estimates = await listWorkspaceEstimates(context);
  return <WorkspacePage title="Estimates"><EstimatesDashboard estimates={estimates} /></WorkspacePage>;
}
