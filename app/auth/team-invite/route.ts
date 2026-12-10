import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fail, parseRouteError } from "@/lib/api";
import { getRequestAppOrigin, hasEmailOtp, hasTrustedOrigin, selectWorkspace, writeSession } from "@/lib/supabase/auth";
import { getSupabaseAdmin, getSupabaseInvitationAuth } from "@/lib/supabase/server";

const payload = z.object({
  invitation: z.uuid(),
  access_token: z.string().min(1).max(8192),
  refresh_token: z.string().min(1).max(1024),
});

// Keep OAuth-style fragments out of request URLs and server logs.
export async function GET(request: NextRequest) {
  const invitation = z.uuid().safeParse(request.nextUrl.searchParams.get("invitation"));
  const nonce = crypto.randomUUID();
  const id = JSON.stringify(invitation.success ? invitation.data : null);
  return new NextResponse(`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Join your showroom · Vizora</title>
<body><main><h1>Join your showroom</h1><p id="status" role="status">Checking your invitation…</p>
<a href="/login">Go to sign in</a></main><script nonce="${nonce}">
const invitation = ${id};
const params = new URLSearchParams(location.hash.slice(1));
history.replaceState(null, "", location.pathname + location.search);
const status = document.getElementById("status");
const body = { invitation, access_token: params.get("access_token"), refresh_token: params.get("refresh_token") };
if (!body.invitation || !body.access_token || !body.refresh_token) {
  status.textContent = "This invitation link is invalid or has expired.";
} else {
  fetch(location.pathname, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .then(async response => {
      if (response.ok) location.replace("/sessions");
      else status.textContent = (await response.json()).error || "Couldn’t accept the invitation.";
    })
    .catch(() => { status.textContent = "Connection lost. Reopen your email invitation to try again."; });
}
</script></body></html>`, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'`,
    },
  });
}

export async function POST(request: NextRequest) {
  if (!hasTrustedOrigin(request) || request.headers.get("origin") !== getRequestAppOrigin(request)) {
    return fail("Request origin is not allowed.", 403);
  }
  try {
    const { invitation, access_token, refresh_token } = payload.parse(await request.json());
    const auth = getSupabaseInvitationAuth();
    const verified = await auth.auth.getUser(access_token);
    const user = verified.data.user;
    if (!hasEmailOtp(access_token) || verified.error || !user?.email_confirmed_at || !user.email || user.is_anonymous) {
      return fail("This invitation link is invalid or has expired.", 401);
    }
    const { data: { session }, error } = await auth.auth.setSession({ access_token, refresh_token });
    if (error || !session || session.user.id !== user.id) return fail("This invitation link has expired.", 401);
    const client = getSupabaseAdmin();
    const email = user.email.toLowerCase();
    const accepted = await client.from("workspace_invitations")
      .update({ status: "accepted", accepted_user_id: user.id, accepted_at: new Date().toISOString() })
      .eq("id", invitation).eq("email", email).eq("status", "sent").select("vendor_id").maybeSingle();
    if (accepted.error) throw new Error(accepted.error.message);
    const membership = accepted.data ? accepted : await client.from("workspace_invitations")
      .select("vendor_id").eq("id", invitation).eq("accepted_user_id", user.id).eq("status", "accepted").maybeSingle();
    if (membership.error) throw new Error(membership.error.message);
    if (!membership.data) return fail("No active invitation matches this email address.", 403);
    const response = NextResponse.json({ data: true }, { headers: { "Cache-Control": "no-store" } });
    selectWorkspace(response, membership.data.vendor_id);
    writeSession(response, session);
    return response;
  } catch (error) {
    return parseRouteError(error);
  }
}
