import { NextResponse, type NextRequest } from "next/server";
import { getConfirmationClient, provisionVendor, vendorDestination, writeSession } from "@/lib/supabase/auth";
import { getAppUrl } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const appUrl = getAppUrl();
  const code = request.nextUrl.searchParams.get("code");
  const { client, writeVerifier } = getConfirmationClient(request);
  const session = code
    ? (await client.auth.exchangeCodeForSession(code)).data.session
    : null;
  const setup = session ? await provisionVendor(session.user) : false;
  const path = setup ? "/onboarding" : session
    ? vendorDestination(request.nextUrl.searchParams.get("next"))
    : "/login?notice=callback";
  const response = NextResponse.redirect(new URL(path, appUrl));
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  if (session) {
    writeSession(response, session);
  }
  writeVerifier(response);
  return response;
}
