import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Session, User } from "@supabase/supabase-js";
import type { NextRequest, NextResponse } from "next/server";
import { lanDevOrigin } from "@/lib/dev-origin";
import type { Vendor } from "@/lib/types";
import { getAppUrl, getSupabaseAdmin, getSupabaseAuth } from "./server";

export const accessCookie = "vizora-access";
export const refreshCookie = "vizora-refresh";
const verifierCookie = "vizora-verifier";
export const vendorFields =
  "id,business_name,logo_path,logo_url,contact_name,phone,email,website,address,brand_color,created_at,updated_at";

export class VendorAccessError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function vendorDestination(value: unknown) {
  if (
    typeof value === "string" &&
    /^\/(products|catalog|catalogue|sessions|settings|administration|team|estimates|analytics|design-studio|dashboard|projects)(\/|\?|$)/.test(value) &&
    !value.includes("\\") &&
    !/[\r\n]/.test(value)
  ) {
    const url = new URL(value, "https://vizora.invalid");
    if (/^\/(products|catalog|catalogue|sessions|settings|administration|team|estimates|analytics|design-studio|dashboard|projects)(\/|$)/.test(url.pathname)) {
      return url.pathname + url.search;
    }
  }
  return "/sessions";
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: getAppUrl().startsWith("https:"),
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export function writeSession(response: NextResponse, session: Session | null) {
  response.cookies.set(accessCookie, session?.access_token ?? "", cookieOptions(session?.expires_in ?? 0));
  response.cookies.set(refreshCookie, session?.refresh_token ?? "", cookieOptions(session ? 14 * 86400 : 0));
}

export function getConfirmationClient(request: NextRequest) {
  let verifier = request.cookies.get(verifierCookie)?.value ?? null;
  const client = getSupabaseAuth({
    getItem: (key) => key === "vizora-auth-code-verifier" ? verifier : null,
    setItem: (key, value) => {
      if (key === "vizora-auth-code-verifier") verifier = value;
    },
    removeItem: (key) => {
      if (key === "vizora-auth-code-verifier") verifier = null;
    },
  });
  return {
    client,
    writeVerifier(response: NextResponse) {
      response.cookies.set(verifierCookie, verifier ?? "", cookieOptions(verifier ? 3600 : 0));
    },
  };
}

export function getRequestAppOrigin(request: Request) {
  const appUrl = getAppUrl();
  const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/;
  const host = request.headers.get("host");
  if (
    process.env.NODE_ENV === "development" &&
    localHost.test(new URL(appUrl).host) &&
    host
  ) {
    const origin = new URL(request.url).protocol + "//" + host;
    if (localHost.test(host) || (appUrl.startsWith("http:") && origin === lanDevOrigin)) {
      return origin;
    }
  }
  return appUrl;
}

export function hasTrustedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return origin ? origin === getRequestAppOrigin(request) : !request.headers.has("sec-fetch-site");
}

export async function provisionVendor(user: User) {
  if (!user.email_confirmed_at || user.is_anonymous) {
    throw new VendorAccessError("Confirm your email before signing in.", 403);
  }

  const businessName = typeof user.user_metadata.business_name === "string"
    ? user.user_metadata.business_name.trim().slice(0, 120)
    : "";
  const { error } = await getSupabaseAdmin().from("vendors").upsert(
    { owner_user_id: user.id, business_name: businessName || "My showroom" },
    { onConflict: "owner_user_id", ignoreDuplicates: true },
  );
  if (error) throw new Error(error.message);
}

export type VendorContext = {
  client: ReturnType<typeof getSupabaseAdmin>;
  vendor: Vendor;
};

export async function requireVendor(): Promise<VendorContext> {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const token = cookieStore.get(accessCookie)?.value;
  if (!token) throw new VendorAccessError("Sign in to continue.", 401);

  const { data: { user }, error: authError } = await getSupabaseAuth().auth.getUser(token);
  if (authError || !user || user.is_anonymous || !user.email_confirmed_at) {
    throw new VendorAccessError("Sign in to continue.", 401);
  }

  const client = getSupabaseAdmin();
  const { data, error } = await client
    .from("vendors")
    .select(vendorFields)
    .eq("owner_user_id", user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new VendorAccessError("No showroom is linked to this account.", 403);
  const expectedWorkspace = requestHeaders.get("x-vizora-workspace");
  if (expectedWorkspace !== null && data.id !== expectedWorkspace) {
    throw new VendorAccessError("The signed-in workspace has changed.", 403);
  }
  return { client, vendor: data as Vendor };
}

export const requireVendorPage = cache(async function requireVendorPage() {
  try {
    return await requireVendor();
  } catch (error) {
    if (error instanceof VendorAccessError) {
      const destination = vendorDestination((await headers()).get("x-vizora-destination"));
      redirect(`/login?${new URLSearchParams({ next: destination })}`);
    }
    throw error;
  }
});
