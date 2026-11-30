import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  accessCookie, getRequestAppOrigin, hasTrustedOrigin, provisionVendor,
  refreshCookie, requireVendor, VendorAccessError, vendorDestination, writeSession,
} from "@/lib/supabase/auth";
import { getSupabaseAdmin, getSupabaseAuth } from "@/lib/supabase/server";

const credentialsSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(256),
});

export async function GET(request: NextRequest) {
  const destination = vendorDestination(request.nextUrl.searchParams.get("next"));
  const origin = getRequestAppOrigin(request);

  try {
    await requireVendor();
  } catch (error) {
    if (!(error instanceof VendorAccessError)) throw error;

    const login = new URL("/login", origin);
    login.searchParams.set("next", destination);
    const response = NextResponse.redirect(login, 303);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  const response = NextResponse.redirect(new URL(destination, origin), 303);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function POST(request: NextRequest) {
  if (!hasTrustedOrigin(request)) {
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  }
  const form = await request.formData();
  const intent = form.get("intent");
  const appUrl = getRequestAppOrigin(request);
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

  if (intent === "signup") {
    const { error } = await getSupabaseAdmin().auth.admin.createUser({
      email: credentials.data.email,
      password: credentials.data.password,
      email_confirm: true,
      user_metadata: { business_name: businessName },
    });
    if (error) return notice("signup-failed");
  }

  const { data, error } = await getSupabaseAuth().auth.signInWithPassword(credentials.data);
  if (error || !data.session) {
    return notice(intent === "signup" ? "signup-failed" : "login-failed");
  }

  const response = redirectTo(destination);
  response.headers.set("Cache-Control", "private, no-store");
  await provisionVendor(data.session.user);
  writeSession(response, data.session);
  return response;
}
