import { ok, parseRouteError } from "@/lib/api";
import { requireWorkspaceMember } from "@/lib/supabase/auth";
import { getVendorLogo } from "@/lib/supabase/data";

export async function GET() {
  try {
    const { client, vendor } = await requireWorkspaceMember();
    const [products, catalogs, sessions, logoUrl] = await Promise.all([
      client.from("products").select("id", { count: "exact", head: true }).eq("vendor_id", vendor.id),
      client.from("catalogs").select("id", { count: "exact", head: true }).eq("vendor_id", vendor.id),
      client.from("sessions").select("id", { count: "exact", head: true }).eq("vendor_id", vendor.id),
      getVendorLogo(client, vendor.id, vendor.logo_path),
    ]);

    return ok({
      vendor: { business_name: vendor.business_name, logo_url: logoUrl },
      products: products.count ?? undefined,
      catalogs: catalogs.count ?? undefined,
      sessions: sessions.count ?? undefined,
    });
  } catch (error) {
    return parseRouteError(error);
  }
}
