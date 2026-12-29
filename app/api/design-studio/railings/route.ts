import { isRailingShowroom } from "@/lib/showroom";
import { ok, parseRouteError } from "@/lib/api";
import { requireWorkspaceMember } from "@/lib/supabase/auth";
import { approvedRailings } from "@/lib/catalogue/approved-railings.mjs";

export async function GET() {
  try {
    const { client, vendor } = await requireWorkspaceMember();
    return ok(await approvedRailings(client, vendor.id, isRailingShowroom(vendor.business_category)), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return parseRouteError(error);
  }
}
