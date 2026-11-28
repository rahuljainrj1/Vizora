import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  accessCookie, getConfirmationClient, hasTrustedOrigin, provisionVendor,
  refreshCookie, vendorDestination, writeSession,
} from "@/lib/supabase/auth";
import { getAppUrl, getSupabaseAdmin, getSupabaseAuth } from "@/lib/supabase/server";

const credentialsSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(256),
});

export async function POST(request: NextRequest) {
  if (!hasTrustedOrigin(request)) {
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  }
  const form = await request.formData();
  const intent = form.get("intent");
  const appUrl = getAppUrl();
  const destination = vendorDestination(form.get("next"));
  const redirectTo = (path: string) => NextResponse.redirect(new URL(path, appUrl), 303);

  if (intent === "logout") {
    const access = request.cookies.get(accessCookie)?.value;
    const refresh = request.cookies.get(refreshCookie)?.value;
    const token = access ?? (refresh
      ? (await getSupabaseAuth().auth.refreshSession({ refresh_token: refresh })).data.session?.access_token
      : undefined);
    if (token) await getSupabaseAdmin().auth.admin.signOut(token, "local");
    const response = redirectTo("/login");
    writeSession(response, null);
    return response;
  }

  const login = new URL("/login", appUrl);
  login.searchParams.set("next", destination);
  if (intent === "signup") login.searchParams.set("mode", "signup");
  const notice = (message: string) => {
    login.searchParams.set("notice", message);
    return NextResponse.redirect(login, 303);
  };

  const credentials = credentialsSchema.safeParse({
    email: String(form.get("email") ?? "").trim(),
    password: form.get("password"),
  });
  const businessName = String(form.get("businessName") ?? "").trim();
  if (!credentials.success || !["login", "signup"].includes(String(intent))) return notice("invalid");
  if (intent === "signup" && (
    credentials.data.password.length < 8 || !businessName || businessName.length > 120
  )) return notice("invalid");

  const confirmation = getConfirmationClient(request);
  const auth = confirmation.client.auth;
  const callback = new URL("/auth/callback", appUrl);
  callback.searchParams.set("next", destination);
  const result = intent === "signup"
    ? await auth.signUp({
        ...credentials.data,
        options: { data: { business_name: businessName }, emailRedirectTo: callback.toString() },
      })
    : await auth.signInWithPassword(credentials.data);
  if (result.error) return notice(intent === "signup" ? "signup-failed" : "login-failed");

  const session = result.data.session;
  const response = session ? redirectTo(destination) : notice("confirm");
  if (session) {
    await provisionVendor(session.user);
    writeSession(response, session);
  }
  if (intent === "signup") confirmation.writeVerifier(response);
  return response;
}
