import { z } from "zod";
import { fail, ok, parseRouteError } from "@/lib/api";
import { listInvitations, sendInvitation } from "@/lib/onboarding/invitations";
import { hasTrustedOrigin, requireVendor } from "@/lib/supabase/auth";

const recipients = z.array(z.email().max(254)).min(1).max(10);

export async function GET() {
  try {
    return ok(await listInvitations(await requireVendor()));
  } catch (error) {
    return parseRouteError(error);
  }
}

export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) return fail("Request origin is not allowed.", 403);
  try {
    const context = await requireVendor();
    const emails = [...new Set(recipients.parse(await request.json()).map((email) => email.toLowerCase()))];
    const results = await Promise.allSettled(emails.map((email) => sendInvitation(context, email)));
    const errors = results.flatMap((result, index) => result.status === "rejected"
      ? [`${emails[index]} · ${result.reason instanceof Error ? result.reason.message : "Couldn’t send the invitation."}`] : []);
    return ok({ invitations: await listInvitations(context), errors });
  } catch (error) {
    return parseRouteError(error);
  }
}
