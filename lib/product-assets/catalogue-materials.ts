import { z } from "zod";
import { apiFetch } from "@/lib/client-api";
import type { CatalogueAsset, CatalogueProduct, ProductPage } from "@/lib/catalogue/types";
import { sampleCropSchema, materialAssetSchema, texturePropertiesSchema, type CatalogueReference, type Surface } from "./materials";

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
  return page;
}

export async function loadCatalogueOption(surface: Surface, reference: CatalogueReference, signal: AbortSignal) {
  const page = await loadCataloguePage(surface, 0, signal, { productId: reference.productId });
  const product = page.products.find(({ id }) => id === reference.productId);
  const option = product && (reference.crop?sampleOption(product,surface,reference.variantId,false,reference):studioOptions(product, surface).find(({ reference: candidate }) =>
    candidate.materialId === reference.materialId && candidate.variantId === reference.variantId));
  return product && option ? { ...option, product } : null;
}

// A swatch gives an approximate repeat, never a calibrated supplier material.
// Never replace a pinned texture, a technical drawing or an unrelated variant.
export function sampleOption(product:CatalogueProduct,surface:Surface,variantId?:string,assigned=false,selected?:CatalogueReference){
  if(product.status!=="active"||(!assigned&&!product.compatibleSurfaces.includes(catalogueSurface(surface))))return;
  const variant=product.variants.find(v=>v.id===variantId);
  if(variantId&&!variant?.image_id)return;
  const candidates=product.assets.filter(a=>a.url&&(a.asset_type==="material_sample"||
    (a.asset_type==="photograph"&&sampleCropSchema.safeParse(selected?.crop??a.asset_metadata?.sampleCrop).success))&&
    (!selected||selected.materialId===a.id)&&
    (!a.asset_metadata?.surfaces?.length||a.asset_metadata.surfaces.includes(catalogueSurface(surface)))&&
    (variantId?a.id===variant?.image_id:!product.variants.some(v=>v.image_id===a.id)));
  const asset=candidates.length===1?candidates[0]:candidates.find(a=>a.is_primary);
  if(!asset)return;
  const crop=sampleCropSchema.safeParse(selected?.crop??asset.asset_metadata?.sampleCrop).data;
  const material=materialAssetSchema.safeParse({
    crop,id:asset.id,source:"sample:"+asset.id,label:[product.name,variant?.label].filter(Boolean).join(" · ")+" (sample preview)",
    category:product.material_type||product.category||"Material sample",finish:product.catalogue_attributes?.finish||"Uncalibrated",
    surfaces:[surface],metres:crop?[1.6,Math.min(4,Math.max(.25,1.6*crop[3]/crop[2]))]:surface==="worktop"?[1.6,1.6]:[1,1],rotation:0,metalness:0,roughness:0.55,relief:0,
    maps:{albedo:asset.url},identity:{kind:"catalogue",productId:product.id,variantId}
  });
  if(!material.success)return;
  return {material:material.data,asset,variant,reference:{materialId:asset.id,productId:product.id,variantId,crop}};
}
export function studioOptions(product:CatalogueProduct,surface:Surface){
  const options=catalogueOptions(product,surface);
  for(const variant of [undefined,...product.variants]){
    if(options.some(o=>o.reference.variantId===variant?.id))continue;
    const sample=sampleOption(product,surface,variant?.id);
    if(sample)options.push(sample);
  }
  return options;
}
