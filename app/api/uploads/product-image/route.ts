import { assertVendorRows } from "@/lib/supabase/data";
import { fail, ok, parseRouteError, setupRequired } from "@/lib/api";
import { requireVendor } from "@/lib/supabase/auth";
import {
  isSupabaseConfigured,
  signStorageObjects,
} from "@/lib/supabase/server";
import { storeProductImages } from "@/lib/supabase/product-images";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return setupRequired();

  try {
    const { client, vendor } = await requireVendor();
    const formData = await request.formData();
    const productId = String(formData.get("productId") ?? "");
    const files = formData
      .getAll("files")
      .filter((file): file is File => file instanceof File);

    if (!productId) return fail("Product id is required", 422);
    if (!files.length) return fail("At least one image is required", 422);

    await assertVendorRows(client, vendor.id, "products", [productId]);
    const { count, error: countError } = await client
      .from("product_images")
      .select("id", { count: "exact", head: true })
      .eq("vendor_id", vendor.id)
      .eq("product_id", productId);

    if (countError) throw new Error(countError.message);

    const inserted = await storeProductImages({ client, vendor }, productId, files, count ?? 0);
    const urls = await signStorageObjects(client, "product-images", vendor.id,
      inserted.map((image) => image.storage_path));
    return ok(inserted.map((image) => ({
      ...image,
      public_url: urls.get(image.storage_path) ?? "",
    })));
  } catch (error) {
    return parseRouteError(error);
  }
}
