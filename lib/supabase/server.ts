import { createClient, type SupportedStorage } from "@supabase/supabase-js";

export function isSupabaseConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error("Supabase service credentials are missing");
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function getPublicUrl(bucket: string, path: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return "";
  return `${url.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/${path}`;
}

export function getAppUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
  const productionDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  let value = configuredUrl;
  let url = configuredUrl ? parseAppUrl(configuredUrl) : null;
  if (
    process.env.VERCEL_ENV === "production" && productionDomain &&
    (!configuredUrl || (url && isLoopbackHostname(url.hostname)))
  ) {
    value = `https://${productionDomain}`;
    url = parseAppUrl(value);
  }
  if (!value || !url) throw new Error("NEXT_PUBLIC_APP_URL is required");

  const localHttp = url.protocol === "http:" && isLoopbackHostname(url.hostname);
  if ((!localHttp && url.protocol !== "https:") || url.origin !== value.replace(/\/$/, "")) {
    throw new Error("NEXT_PUBLIC_APP_URL must be an HTTPS origin or a local HTTP origin");
  }
  return url.origin;
}

function parseAppUrl(value: string) {
  try {
    return new URL(value);
  } catch {
    throw new Error("NEXT_PUBLIC_APP_URL must be an absolute app origin");
  }
}

function isLoopbackHostname(hostname: string) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}

export function getSupabaseAuth(storage?: SupportedStorage) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase Auth URL and anon key are required");

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: Boolean(storage),
      storage,
      storageKey: "vizora-auth",
      flowType: "pkce",
    },
  });
}

export async function signStorageObjects(
  client: ReturnType<typeof getSupabaseAdmin>,
  bucket: "product-images" | "catalog-assets" | "catalogue-sources",
  vendorId: string,
  paths: string[],
) {
  const ownedPaths = [...new Set(paths)].filter((path) =>
    path.startsWith(`${vendorId}/`) &&
    path.split("/").every((segment) => segment && segment !== "." && segment !== ".."),
  );
  const signed = new Map<string, string>();
  for (let offset = 0; offset < ownedPaths.length; offset += 100) {
    const { data, error } = await client.storage.from(bucket)
      .createSignedUrls(ownedPaths.slice(offset, offset + 100), 3600);
    if (error) throw new Error(error.message);
    for (const item of data ?? []) {
      if (item.path && item.signedUrl) signed.set(item.path, item.signedUrl);
    }
  }
  return signed;
}

export function getSupabaseInvitationAuth() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase Auth URL and anon key are required.");
  return createClient(url, key, {
    auth: { flowType: "implicit", autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}
