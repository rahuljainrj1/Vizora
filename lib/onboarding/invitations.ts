import { randomUUID } from "node:crypto";
import { VendorAccessError, type VendorContext } from "@/lib/supabase/auth";
import { getAppUrl, getSupabaseInvitationAuth } from "@/lib/supabase/server";

const invitationFields = "id,email,role,status,attempted_at,sent_at,accepted_at";
export type Invitation = {
  id: string;
  email: string;
  role: "sales";
  status: "sending" | "sent" | "failed" | "accepted";
  attempted_at: string;
  sent_at: string | null;
  accepted_at: string | null;
};

export async function listInvitations({ client, vendor }: VendorContext): Promise<Invitation[]> {
  const result = await client.from("workspace_invitations").select(invitationFields)
    .eq("vendor_id", vendor.id).order("attempted_at", { ascending: false }).limit(100);
  if (result.error) throw new Error(result.error.message);
  return result.data as Invitation[];
}

export async function sendInvitation(context: VendorContext, email: string): Promise<void> {
  const { client, vendor, accountEmail } = context;
  if (accountEmail?.toLowerCase() === email) throw new VendorAccessError("This email already owns the workspace.", 422);

  const attemptId = randomUUID();
  const attemptedAt = new Date().toISOString();
  const staleBefore = new Date(Date.now() - 5 * 60_000).toISOString();
  // A unique recipient row claims the send. A failed or abandoned attempt can be retried.
  const created = await client.from("workspace_invitations")
    .upsert({ vendor_id: vendor.id, email, attempt_id: attemptId, attempted_at: attemptedAt },
      { onConflict: "vendor_id,email", ignoreDuplicates: true }).select("id").maybeSingle();
  if (created.error) throw new Error(created.error.message);
  const claimed = created.data ? created : await client.from("workspace_invitations")
    .update({ status: "sending", attempt_id: attemptId, attempted_at: attemptedAt })
    .eq("vendor_id", vendor.id).eq("email", email)
    .or(`status.eq.failed,and(status.eq.sending,attempted_at.lt.${staleBefore})`)
    .select("id").maybeSingle();
  if (claimed.error) throw new Error(claimed.error.message);
  if (!claimed.data) return;

  const redirect = new URL("/auth/team-invite", getAppUrl());
  redirect.searchParams.set("invitation", claimed.data.id);
  const delivered = await getSupabaseInvitationAuth().auth.signInWithOtp({
    email, options: { emailRedirectTo: redirect.href },
  }).then(({ error }) => !error, () => false);
  const saved = await client.from("workspace_invitations")
    .update({ status: delivered ? "sent" : "failed", sent_at: delivered ? new Date().toISOString() : null })
    .eq("vendor_id", vendor.id).eq("id", claimed.data.id).eq("attempt_id", attemptId);
  if (saved.error) throw new Error(saved.error.message);
}
