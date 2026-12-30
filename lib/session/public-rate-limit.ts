import { getSupabaseAdmin } from "@/lib/supabase/server";

export type PublicRateScope = "page" | "read" | "write" | "note" | "image";

const limits: Record<PublicRateScope, { token: number; ip: number }> = {
  page: { token: 120, ip: 600 },
  read: { token: 120, ip: 600 },
  write: { token: 60, ip: 180 },
  note: { token: 8, ip: 24 },
  image: { token: 180, ip: 900 },
};

export function clientAddress(headers: Headers) {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length <= 128) return realIp;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded && forwarded.length <= 128 ? forwarded : "unknown";
}

export async function consumePublicSessionLimit(
  token: string,
  ip: string,
  scope: PublicRateScope,
) {
  const config = limits[scope];
  const { data, error } = await getSupabaseAdmin().rpc("consume_public_session_rate_limit", {
    p_token: token,
    p_ip: ip,
    p_scope: scope,
    p_token_limit: config.token,
    p_ip_limit: config.ip,
    p_window_seconds: 60,
  });
  if (error) {
    if (process.env.NODE_ENV === "development" && error.code === "PGRST202") {
      return developmentLimit(token, ip, scope);
    }
    console.error("Public session limit failed", error.code);
    throw new Error("Public request protection is unavailable.");
  }
  const result = Array.isArray(data) ? data[0] : data;
  if (!result || typeof result.allowed !== "boolean") {
    throw new Error("Public request protection returned an invalid result.");
  }
  return { allowed: result.allowed, retryAfter: Number(result.retry_after) || 60 };
}

export function rateLimitedResponse(retryAfter: number) {
  return Response.json(
    { error: "Too many requests. Please wait a moment and try again." },
    { status: 429, headers: { "Cache-Control": "private, no-store", "Retry-After": String(retryAfter) } },
  );
}

// Local development may run against a database awaiting the workflow migration.
// Keep production on the shared, atomic database limiter.
const counts = new Map<string, number>();
let minute = -1;
function developmentLimit(token: string, ip: string, scope: PublicRateScope) {
  const now = Date.now();
  const windowId = Math.floor(now / 60000);
  if (minute !== windowId) {
    counts.clear();
    minute = windowId;
    console.warn("Using local session limits. See scripts/repair-public-session-limits.sql.");
  }
  function increment(key: string) {
    if (!counts.has(key) && counts.size >= 10000) return Infinity;
    const next = (counts.get(key) ?? 0) + 1;
    counts.set(key, next);
    return next;
  }
  const byToken = increment(`token:${scope}:${token}`);
  const byIp = increment(`ip:${scope}:${ip}`);
  return {
    allowed: byToken <= limits[scope].token && byIp <= limits[scope].ip,
    retryAfter: 60 - Math.floor(now / 1000) % 60,
  };
}
