import { z } from "zod";
import { ok, parseRouteError } from "@/lib/api";
import { requireVendor } from "@/lib/supabase/auth";
import { catalogueProducts } from "@/lib/catalogue/service";

const query = z.object({
  surface: z.enum(["cabinet", "countertop", "backsplash", "floor", "wall"]).optional(),
  category: z.uuid().optional(),
  brand: z.string().trim().max(500).optional(),
  material: z.string().trim().max(500).optional(),
  search: z.string().trim().max(120).optional(),
  productId: z.uuid().optional(),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
});

export async function GET(request: Request) {
  try {
    const context = await requireVendor();
    const filters = query.parse(Object.fromEntries(new URL(request.url).searchParams));
    return ok(await catalogueProducts(context, { ...filters, status: "active", studio: true }));
  } catch (error) {
    return parseRouteError(error);
  }
}
