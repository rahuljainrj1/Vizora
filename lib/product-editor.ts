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
  if (!productId && compressedFiles.length) {
    const body = new FormData();
    body.append("product", JSON.stringify(payload));
    compressedFiles.forEach(file => body.append("files", file));
    const result = await apiFetch<{ product: Product; photosSaved: boolean }>("/api/products", { method: "POST", body });
    if (!result.photosSaved) throw new ProductPhotoUploadError(result.product, new Error("Photo upload failed"));
    return result.product;
  }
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
