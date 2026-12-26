import { storeProductImages } from "@/lib/supabase/product-images";
import { requireVendor } from "@/lib/supabase/auth";
import { ok, parseRouteError, setupRequired } from "@/lib/api";
import { productSchema } from "@/lib/schemas/product";
import { getBootstrapData, saveProduct } from "@/lib/supabase/data";
import { isSupabaseConfigured } from "@/lib/supabase/server";

export async function GET() {
  if (!isSupabaseConfigured()) return setupRequired();

  try {
    const context = await requireVendor();
    const data = await getBootstrapData(context);
    return ok(data.products);
  } catch (error) {
    return parseRouteError(error);
  }
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return setupRequired();

  try {
    const started = performance.now();
    const context = await requireVendor();
    const form = request.headers.get("content-type")?.startsWith("multipart/form-data")
      ? await request.formData() : null;
    const input = productSchema.parse(form ? JSON.parse(String(form.get("product"))) : await request.json());
    const product = await saveProduct(context, input);
    const saved = performance.now();
    const timing = `product;dur=${Math.round(saved - started)}`;
    if (!form) return ok(product, { headers: { "Server-Timing": timing } });
    const files = form.getAll("files").filter((file): file is File => file instanceof File);
    let photosSaved = false;
    try {
      if (files.length) {
        await storeProductImages(context, product.id, files, 0);
        photosSaved = true;
      }
    } catch {
      // Return the committed ID so retries update this product.
    }
    return ok({ product, photosSaved }, {
      headers: { "Server-Timing": `${timing}, photos;dur=${Math.round(performance.now() - saved)}` },
    });
  } catch (error) {
    return parseRouteError(error);
  }
}
