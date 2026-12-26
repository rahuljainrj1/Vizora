import { saveWithPhotos } from "@/lib/product-photo-save";
import { stageProductImages } from "@/lib/supabase/product-images";
import { requireVendor } from "@/lib/supabase/auth";
import { fail, ok, parseRouteError, setupRequired } from "@/lib/api";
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
    if (!form) {
      const product = await saveProduct(context, productSchema.parse(await request.json()));
      return ok(product, { headers: { "Server-Timing": `product;dur=${Math.round(performance.now() - started)}` } });
    }
    const files = form.getAll("files");
    if (!files.length || !files.every((file): file is File =>
      file instanceof File && file.size > 0 && file.type.startsWith("image/"))) {
      return fail("Choose a valid product photo.", 422);
    }
    let payload: unknown;
    try {
      payload = JSON.parse(String(form.get("product")));
    } catch {
      return fail("Invalid product details.", 422);
    }
    const input = productSchema.parse(payload);
    if (!input.sku) return fail("SKU is required.", 422);
    const id = crypto.randomUUID();
    const startWork = performance.now();
    const timings = [`setup;dur=${Math.round(startWork - started)}`];
    const result = await saveWithPhotos(
      async () => {
        const product = await saveProduct(context, input, { createId: id });
        timings.push(`product;dur=${Math.round(performance.now() - startWork)}`);
        return product;
      },
      async () => {
        const batch = await stageProductImages(context, id, files);
        timings.push(`photos;dur=${Math.round(performance.now() - startWork)}`);
        return batch;
      },
    );
    timings.push(`total;dur=${Math.round(performance.now() - started)}`);
    return ok(result, { headers: { "Server-Timing": timings.join(", ") } });
  } catch (error) {
    return parseRouteError(error);
  }
}
