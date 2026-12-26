import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Session, User } from "@supabase/supabase-js";
import type { NextRequest, NextResponse } from "next/server";
import { lanDevOrigin } from "@/lib/dev-origin";
import { newOnboarding } from "@/lib/onboarding/model";
import type { Vendor } from "@/lib/types";
import { getAppUrl, getSupabaseAdmin, getSupabaseAuth } from "./server";

export const accessCookie = "vizora-access";
export const selectedWorkspaceCookie = "vizora-selected-workspace";
export const refreshCookie = "vizora-refresh";
const verifierCookie = "vizora-verifier";
export const vendorFields =
  "id,business_name,logo_path,logo_url,contact_name,phone,email,website,address,city,state,country,business_category,brand_color,created_at,updated_at";

export class VendorAccessError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function vendorDestination(value: unknown) {
  if (
    typeof value === "string" &&
    /^\/(products|catalog|catalogue|sessions|settings|administration|team|estimates|analytics|onboarding|design-studio|dashboard|projects)(\/|\?|$)/.test(value) &&
    !value.includes("\\") &&
    !/[\r\n]/.test(value)
  ) {
    const url = new URL(value, "https://vizora.invalid");
    if (/^\/(products|catalog|catalogue|sessions|settings|administration|team|estimates|analytics|onboarding|design-studio|dashboard|projects)(\/|$)/.test(url.pathname)) {
      return url.pathname + url.search;
    }
  }
  return "/dashboard";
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
  if (!session) response.cookies.set(selectedWorkspaceCookie, "", cookieOptions(0));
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
  const client = getSupabaseAdmin();
  const { data: membership, error: membershipError } = await client.from("workspace_invitations")
    .select("id").eq("accepted_user_id", user.id).eq("status", "accepted").limit(1).maybeSingle();
  if (membershipError) throw new Error(membershipError.message);
  if (membership) return false;
  const { data: created, error } = await client.from("vendors").upsert(
    { owner_user_id: user.id, business_name: businessName || "My showroom", email: user.email, onboarding: newOnboarding() },
    { onConflict: "owner_user_id", ignoreDuplicates: true },
  ).select("id").maybeSingle();
  if (error) throw new Error(error.message);
  if (created) return true;
  const current = await client.from("vendors").select("onboarding").eq("owner_user_id", user.id).single();
  if (current.error) throw new Error(current.error.message);
  return current.data.onboarding != null && current.data.onboarding.status !== "completed";
}

// Call only after Supabase Auth has verified the access token.
export function hasEmailOtp(token: string) {
  try {
    const { amr } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
    return Array.isArray(amr) && amr.some(entry => entry?.method === "otp");
  } catch {
    return false;
  }
}

export type VendorContext = {
  client: ReturnType<typeof getSupabaseAdmin>;
  vendor: Vendor;
  access?: "owner" | "sales";
  accountEmail?: string;
  onboarding?: import("@/lib/onboarding/model").Onboarding | null;
};

async function resolveWorkspace(allowSales: boolean): Promise<VendorContext> {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const token = cookieStore.get(accessCookie)?.value;
  if (!token) throw new VendorAccessError("Sign in to continue.", 401);

  const { data: { user }, error: authError } = await getSupabaseAuth().auth.getUser(token);
  if (authError || !user || user.is_anonymous || !user.email_confirmed_at) {
    throw new VendorAccessError("Sign in to continue.", 401);
  }

  const client = getSupabaseAdmin();
  const selected = cookieStore.get(selectedWorkspaceCookie)?.value;
  const { data: owned, error } = await client.from("vendors").select(`${vendorFields},onboarding`)
    .eq("owner_user_id", user.id).maybeSingle();
  if (error) throw new Error(error.message);
  const { onboarding, ...owner } = owned ?? {};
  let data = owned ? owner as Vendor : null;
  let access: VendorContext["access"] = "owner";

  if (hasEmailOtp(token) && (!owned || (selected && selected !== owned.id))) {
    let memberships = client.from("workspace_invitations").select("vendor_id")
      .eq("accepted_user_id", user.id).eq("status", "accepted");
    if (selected && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(selected)) {
      memberships = memberships.eq("vendor_id", selected);
    }
    const { data: member, error: memberError } = await memberships
      .order("accepted_at", { ascending: false }).limit(1).maybeSingle();
    if (memberError) throw new Error(memberError.message);
    if (member) {
      if (!allowSales) throw new VendorAccessError("This action requires a showroom owner.", 403);
      const result = await client.from("vendors").select(vendorFields).eq("id", member.vendor_id).single();
      if (result.error) throw new Error(result.error.message);
      data = result.data as Vendor;
      access = "sales";
    }
  }
  if (!data) throw new VendorAccessError("No showroom is linked to this account.", 403);
  const expectedWorkspace = requestHeaders.get("x-vizora-workspace");
  if (expectedWorkspace !== null && data.id !== expectedWorkspace) {
    throw new VendorAccessError("The signed-in workspace has changed.", 403);
  }
  return { client, vendor: data, onboarding: access === "owner" ? onboarding : undefined, access, accountEmail: user.email };
}

export function requireVendor() {
  return resolveWorkspace(false);
}

export function requireWorkspaceMember() {
  return resolveWorkspace(true);
}

const pageWorkspace = cache(() => resolveWorkspace(true));
const resolveWorkspacePage = cache(async function resolveWorkspacePage(allowSales: boolean) {
  try {
    const context = await pageWorkspace();
    if (!allowSales && context.access === "sales") redirect("/sessions");
    return context;
  } catch (error) {
    if (error instanceof VendorAccessError) {
      if (error.status === 403 && error.message === "This action requires a showroom owner.") redirect("/sessions");
      const destination = vendorDestination((await headers()).get("x-vizora-destination"));
      redirect(`/login?${new URLSearchParams({ next: destination })}`);
    }
    throw error;
  }
});

export function requireVendorPage() {
  return resolveWorkspacePage(false);
}

export function requireWorkspaceMemberPage() {
  return resolveWorkspacePage(true);
}

export function selectWorkspace(response: NextResponse, vendorId: string) {
  response.cookies.set(selectedWorkspaceCookie, vendorId, cookieOptions(14 * 86400));
}
