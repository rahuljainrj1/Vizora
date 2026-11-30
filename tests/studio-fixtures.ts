import type { CatalogueProduct } from "../lib/catalogue/types";

export const productId = "1daabe4b-d5d1-4908-ad72-77410e703917";
export const variantId = "ab6b27d5-8c55-49ec-bfc6-7c9519443713";
export const materialId = "9dce1ea1-c60a-44fb-b67d-a7fbbdffaf68";

export const approvedProduct: CatalogueProduct = {
  id: productId,
  name: "Fixture veneered panel",
  sku: "TEST-042",
  brand: "Fixture brand",
  manufacturer: null,
  collection: "Fixture collection",
  description: null,
  material_type: "Wood veneer",
  finish_color: null,
  status: "active",
  updated_at: "2026-01-01",
  category_id: null,
  category: "Cabinet finishes",
  compatibleSurfaces: ["cabinet"],
  catalogue_attributes: { finish: "Satin" },
  variants: [{ id: variantId, label: "Fixture variant", finish_color: null, image_id: null }],
  assets: [{
    id: materialId,
    asset_type: "seamless_texture",
    asset_metadata: {
      textureStatus: "ready",
      surfaces: ["cabinet"],
      studioMaterial: { metres: [1.8, 1.8], roughness: 0.56, variantId },
    },
    is_primary: true,
    url: "/materials/walnut_veneer/albedo.jpg",
  }],
};

export const photographOnly: CatalogueProduct = {
  ...approvedProduct,
  id: "e1ef9421-ca90-4640-a24f-f4189afd6025",
  name: "Fixture photo-only panel",
  sku: "TEST-043",
  assets: [{ ...approvedProduct.assets[0], asset_type: "photograph" }],
};
