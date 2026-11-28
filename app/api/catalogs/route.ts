import { requireVendor } from "@/lib/supabase/auth";
import { ok, parseRouteError, setupRequired } from "@/lib/api";
import { catalogSchema } from "@/lib/schemas/catalog";
import { getBootstrapData, saveCatalog } from "@/lib/supabase/data";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export async function GET() {
  if (!isSupabaseConfigured()) return setupRequired();

  try {
    const context = await requireVendor();
    const data = await getBootstrapData(context);
    return ok(data.catalogs);
  } catch (error) {
    return parseRouteError(error);
  }
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return setupRequired();

  try {
    const context = await requireVendor();
    const input = catalogSchema.parse(await request.json());
    const catalog = await saveCatalog(context, input);
    return ok(catalog);
  } catch (error) {
    return parseRouteError(error);
  }
}
