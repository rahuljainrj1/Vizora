import { apiFetch } from "@/lib/client-api";
import { compressImage } from "@/lib/image-compression";
import type { Product } from "@/lib/types";
import type { ProductFormPayload } from "@/components/products/product-form-dialog";

export class ProductPhotoUploadError extends Error {
  constructor(readonly product: Product, cause: unknown) {
    super("Product details were saved, but the photos couldn’t be uploaded. Try again or remove the photos.", { cause });
  }
}

export async function saveProductEntry(payload: ProductFormPayload, files: File[], productId?: string) {
  const compressedFiles = await Promise.all(files.map(file => compressImage(file)));
  const product = await apiFetch<Product>(productId ? `/api/products/${productId}` : "/api/products", {
    method: productId ? "PUT" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (compressedFiles.length) {
    const formData = new FormData();
    formData.append("productId", product.id);
    compressedFiles.forEach(file => formData.append("files", file));
    try {
      await apiFetch("/api/uploads/product-image", { method: "POST", body: formData });
    } catch (error) {
      throw new ProductPhotoUploadError(product, error);
    }
  }

  return product;
}
