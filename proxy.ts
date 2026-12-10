import { NextResponse, type NextRequest } from "next/server";
import { accessCookie, getRequestAppOrigin, hasTrustedOrigin, refreshCookie, writeSession } from "@/lib/supabase/auth";
import { getSupabaseAuth } from "@/lib/supabase/server";
import {
  isOwnerOnlyWorkspacePath,
  normalizeWorkspaceRole,
  workspaceRoleCookie,
} from "@/lib/workspace-role";

export async function proxy(request: NextRequest) {
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && !hasTrustedOrigin(request)) {
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  }

  const path = request.nextUrl.pathname;
  const marketing = path === "/" || path === "/demo/selection";
  const page = !marketing && !path.startsWith("/api/") && path !== "/auth/session";
  const forward = () => {
    const headers = new Headers(request.headers);
    headers.delete("x-vizora-destination");
    if (page) headers.set("x-vizora-destination", path + request.nextUrl.search);
    return NextResponse.next({ request: { headers } });
  };
  const read = request.method === "GET" || request.method === "HEAD";
  const hasAccessToken = Boolean(request.cookies.get(accessCookie)?.value);
  const refreshToken = request.cookies.get(refreshCookie)?.value;
  const loginRedirect = () => {
    const login = new URL("/login", getRequestAppOrigin(request));
    login.searchParams.set("next", path === "/auth/session"
      ? request.nextUrl.searchParams.get("next") ?? "/dashboard"
      : path + request.nextUrl.search);
    const response = NextResponse.redirect(login);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
  if (!hasAccessToken && !refreshToken && read && page) return loginRedirect();

  const role = normalizeWorkspaceRole(
    request.cookies.get(workspaceRoleCookie)?.value,
  );
  if (
    (request.method === "GET" || request.method === "HEAD") &&
    role === "sales" &&
    isOwnerOnlyWorkspacePath(request.nextUrl.pathname)
  ) {
    const response = NextResponse.redirect(new URL("/catalog", request.url));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  if (!hasAccessToken && refreshToken && (path !== "/auth/session" || read)) {
    const { data: { session }, error } = await getSupabaseAuth().auth.refreshSession({
      refresh_token: refreshToken,
    });
    if (session) {
      request.cookies.set(accessCookie, session.access_token);
      request.cookies.set(refreshCookie, session.refresh_token);
      const response = forward();
      writeSession(response, session);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
    if (error?.status === 400 || error?.status === 401 || error?.status === 403) {
      const response = read && (page || path === "/auth/session")
        ? loginRedirect()
        : marketing
          ? forward()
          : NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
      writeSession(response, null);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  }

  const response = page ? forward() : NextResponse.next();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: [
    "/", "/demo/selection",
    "/products/:path*", "/catalogue/:path*", "/catalog/:path*", "/sessions/:path*", "/settings/:path*",
    "/design-studio/:path*", "/projects", "/dashboard", "/onboarding", "/team/:path*", "/administration", "/estimates", "/analytics",
    "/auth/session", "/api/workspace/navigation", "/api/design-studio/photo-layout",
    "/api/bootstrap", "/api/categories", "/api/vendor", "/api/products/:path*",
    "/api/catalogs/:path*", "/api/catalog-sessions", "/api/sessions/:path*",
    "/api/onboarding", "/api/team/:path*", "/api/uploads/:path*", "/api/catalogue/:path*",
  ],
};
