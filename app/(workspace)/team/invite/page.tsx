import { WorkspacePage } from "@/components/app/workspace-page";
import { TeamInvitationStep } from "@/components/onboarding/team-invitation-step";
import { listInvitations } from "@/lib/onboarding/invitations";
import { requireVendorPage } from "@/lib/supabase/auth";

export default async function InvitePage() {
  const context = await requireVendorPage();
  return <WorkspacePage title="Invite members">
    <div className="mx-auto grid w-full max-w-2xl gap-5 px-4 py-8 sm:px-6">
      <h2 className="text-2xl font-semibold tracking-tight">Invite team members</h2>
      <TeamInvitationStep vendorId={context.vendor.id} initialInvitations={await listInvitations(context)} />
    </div>
  </WorkspacePage>;
}
