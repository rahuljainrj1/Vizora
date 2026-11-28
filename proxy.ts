import { NextResponse, type NextRequest } from "next/server";
import { accessCookie, hasTrustedOrigin, refreshCookie, writeSession } from "@/lib/supabase/auth";
import { getAppUrl, getSupabaseAuth } from "@/lib/supabase/server";

export async function proxy(request: NextRequest) {
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && !hasTrustedOrigin(request)) {
    return NextResponse.json({ error: "Request origin is not allowed." }, { status: 403 });
  }

  const hasAccessToken = request.cookies.has(accessCookie);
  const refreshToken = request.cookies.get(refreshCookie)?.value;
  if (
    !hasAccessToken && !refreshToken &&
    (request.method === "GET" || request.method === "HEAD") &&
    !request.nextUrl.pathname.startsWith("/api/")
  ) {
    const login = new URL("/login", getAppUrl());
    login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    const response = NextResponse.redirect(login);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  if (!hasAccessToken && refreshToken) {
    const { data: { session } } = await getSupabaseAuth().auth.refreshSession({
      refresh_token: refreshToken,
    });
    if (session) {
      request.cookies.set(accessCookie, session.access_token);
      request.cookies.set(refreshCookie, session.refresh_token);
      const response = NextResponse.next({ request: { headers: request.headers } });
      writeSession(response, session);
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    }
  }

  const response = NextResponse.next();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: [
    "/products/:path*", "/catalog/:path*", "/sessions/:path*", "/settings/:path*",
    "/api/bootstrap", "/api/categories", "/api/vendor", "/api/products/:path*",
    "/api/catalogs/:path*", "/api/catalog-sessions", "/api/sessions/:path*",
    "/api/uploads/:path*",
  ],
};
