import { z } from "zod";
import { apiFetch } from "@/lib/client-api";
import type { CatalogueAsset, CatalogueProduct, ProductPage } from "@/lib/catalogue/types";
import { materialAssetSchema, texturePropertiesSchema, type CatalogueReference, type Surface } from "./materials";

export type CatalogueFilters = { search?: string; brand?: string; category?: string; material?: string };

const mapRoles = z.enum(["normal", "roughness", "ao", "metalness", "height"]);
const studioMetadata = texturePropertiesSchema.partial({ metalness: true, rotation: true, relief: true }).extend({
  variantId: z.uuid().optional(),
  maps: z.partialRecord(mapRoles, z.uuid()).optional(),
});

function catalogueSurface(surface: Surface) {
  return surface === "worktop" ? "countertop" : surface;
}

function isReady(asset: CatalogueAsset, surface: Surface) {
  return asset.asset_type === "seamless_texture"
    && asset.asset_metadata?.textureStatus === "ready"
    && asset.asset_metadata.surfaces?.includes(catalogueSurface(surface))
    && !!asset.url;
}

export function catalogueOptions(product: CatalogueProduct, surface: Surface) {
  if (product.status !== "active" || !product.compatibleSurfaces.includes(catalogueSurface(surface))) return [];
  return product.assets.flatMap((asset) => {
    if (!isReady(asset, surface)) return [];
    const config = studioMetadata.safeParse(asset.asset_metadata.studioMaterial);
    if (!config.success) return [];
    const { variantId, maps: mapIds, ...properties } = config.data;
    const variant = product.variants.find(({ id }) => id === variantId);
    if (variantId && !variant) return [];
    // Product-level materials and variant-specific materials have distinct identities.
    const maps: Record<string, string> = { albedo: asset.url! };
    for (const [role, id] of Object.entries(mapIds ?? {})) {
      const related = product.assets.find((candidate) => candidate.id === id && isReady(candidate, surface));
      if (!related?.url || id === asset.id) return [];
      maps[role] = related.url;
    }
    const material = materialAssetSchema.safeParse({
      ...properties,
      id: asset.id,
      label: variant ? `${product.name} · ${variant.label}` : product.name,
      category: product.material_type || product.category || "Surface finish",
      finish: product.catalogue_attributes?.finish || "Finish unspecified",
      surfaces: [surface],
      source: asset.id,
      rotation: properties.rotation ?? 0,
      metalness: properties.metalness ?? 0,
      relief: properties.relief ?? 0.25,
      maps,
      identity: {
        kind: "catalogue", productId: product.id, variantId,
        brand: product.brand || product.manufacturer || undefined,
        collection: product.collection || undefined,
        sku: product.sku || undefined,
      },
    });
    if (!material.success) return [];
    const reference: CatalogueReference = { materialId: asset.id, productId: product.id, variantId };
    return [{ material: material.data, reference, asset, variant }];
  });
}

export async function loadCataloguePage(
  surface: Surface, offset: number, signal: AbortSignal, filters: CatalogueFilters & { productId?: string } = {},
) {
  const params = new URLSearchParams({ surface: catalogueSurface(surface), offset: String(offset) });
  for (const [name, value] of Object.entries(filters)) if (value?.trim()) params.set(name, value.trim());
  const page = await apiFetch<ProductPage>(`/api/catalogue/active?${params}`, { signal, cache: "no-store" });
console.log(`[studio] ${surface}: API returned ${page.products.length} products`);
console.table(page.products.map(product => ({
  name: product.name,
  compatible: product.compatibleSurfaces?.join(","),
  assets: product.assets.map(a => `${a.asset_type}:${a.asset_metadata?.textureStatus ?? "-"}:${a.url ? "url" : "NO-URL"}`).join(" | "),
  usable: catalogueOptions(product, surface).length,
})));
return page;
}

export async function loadCatalogueOption(surface: Surface, reference: CatalogueReference, signal: AbortSignal) {
  const page = await loadCataloguePage(surface, 0, signal, { productId: reference.productId });
  const product = page.products.find(({ id }) => id === reference.productId);
  const option = product && catalogueOptions(product, surface).find(({ reference: candidate }) =>
    candidate.materialId === reference.materialId && candidate.variantId === reference.variantId);
  return product && option ? { ...option, product } : null;
}
