import type { VendorContext } from "./auth";
import { getPublicUrl } from "./server";
import type { ProductImage } from "@/lib/types";

function safeFileName(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Existing products must have passed the workspace ownership check.
export async function storeProductImages(
  context: VendorContext, productId: string, files: File[], existingCount: number,
) {
  const batch = await stageProductImages(context, productId, files, existingCount);
  return batch.attach();
}

// For new products the caller must supply a fresh server-generated ID.
export async function stageProductImages(
  { client, vendor }: VendorContext, productId: string, files: File[], existingCount = 0,
) {
  const bucket = client.storage.from("product-images");
  const uploaded: string[] = [];
  const rows = files.map((file, index) => {
    const path = `${vendor.id}/${productId}/${crypto.randomUUID()}-${safeFileName(file.name || "product-image.jpg")}`;
    return {
      vendor_id: vendor.id, product_id: productId, storage_path: path,
      public_url: getPublicUrl("product-images", path), alt_text: file.name,
      sort_order: existingCount + index, is_primary: existingCount + index === 0,
    };
  });
  async function cleanup() {
    if (uploaded.length) await bucket.remove(uploaded).catch(() => undefined);
  }
  for (let start = 0; start < files.length; start += 3) {
    const results = await Promise.allSettled(files.slice(start, start + 3).map(async (file, offset) => {
      const path = rows[start + offset].storage_path;
      const { error } = await bucket.upload(path, file, { contentType: file.type || "image/jpeg", upsert: false });
      if (error) throw new Error(error.message);
      uploaded.push(path);
    }));
    const failure = results.find(result => result.status === "rejected");
    if (failure) {
      await cleanup();
      throw failure.reason;
    }
  }
  return {
    discard: cleanup,
    async attach() {
      const { data, error } = await client.from("product_images").insert(rows).select("*");
      if (error) {
        if (error.code) await cleanup();
        throw new Error(error.message);
      }
      return (data as ProductImage[]).sort((a, b) => a.sort_order - b.sort_order);
    },
  };
}
