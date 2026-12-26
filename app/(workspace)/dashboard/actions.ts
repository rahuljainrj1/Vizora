"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireWorkspaceMember } from "@/lib/supabase/auth";

export async function completeFollowUp(sessionId: string, through: string) {
  const { client, vendor } = await requireWorkspaceMember();
  if (!z.uuid().safeParse(sessionId).success || !z.iso.datetime({ offset: true }).safeParse(through).success ||
    Date.parse(through) > Date.now()) return false;

  // A stale tab must never roll back another team member's acknowledgement.
  const { error } = await client.from("sessions")
    .update({ follow_up_handled_through: through })
    .eq("vendor_id", vendor.id).eq("id", sessionId).eq("status", "active")
    .or(`follow_up_handled_through.is.null,follow_up_handled_through.lt.${through}`);
  if (error) return false;
  revalidatePath("/dashboard");
  return true;
}
