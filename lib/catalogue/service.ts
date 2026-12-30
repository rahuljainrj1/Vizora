import { railGroup, railGroups } from "./railing.mjs";
import { isRailingShowroom } from "@/lib/showroom";
import type { VendorContext } from "@/lib/supabase/auth";
import { signStorageObjects } from "@/lib/supabase/server";
import { categorySurfaces } from "./model.mjs";
import type { CatalogueProduct, ProductPage } from "./types";

export function checked<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error) throw new Error(error.message);
  return data;
}

const productFields = "id,source_document_id,name,sku,brand,manufacturer,collection,description,material_type,finish_color,status,updated_at,category_id,catalogue_attributes";
export const pageSize = 24;
export async function catalogueProducts({ client, vendor }: Pick<VendorContext,"client"> & {vendor:Pick<VendorContext["vendor"],"id"|"business_category">}, filters: {
  offset?: number; status?: "active" | "archived"; category?: string; brand?: string;
  material?: string; search?: string; surface?: string; studio?: boolean; productIds?: string[]; sessionMedia?: {token:string;ids:Set<string>}; productId?: string;
}): Promise<ProductPage> {
  const categoryRequest = Promise.resolve(client.from("categories").select("id,name")
    .eq("vendor_id", vendor.id).is("parent_id", null).order("name"));
  const surface = filters.surface;
  const offset = filters.offset ?? 0;
  let query = client.from("products")
    .select(productFields, { count: "exact" })
    .eq("vendor_id", vendor.id);
  if(filters.productIds) query=query.in("id",filters.productIds);
  if (filters.productId) query = query.eq("id", filters.productId);
  if (filters.status) query = query.eq("status", filters.status);
  const group = filters.category?.startsWith("rail:") ? filters.category.slice(5) : null;
  const dedicated = isRailingShowroom(vendor.business_category);
  if (filters.category && !group) query = query.eq("category_id", filters.category);
  if (filters.brand) query = query.eq("brand", filters.brand);
  if (filters.material) query = query.eq("material_type", filters.material);
  if (surface) {
    const surfaceCategories = checked(await categoryRequest) ?? [];
    const compatibleCategories = surfaceCategories.filter(category => categorySurfaces(category.name).includes(surface));
    if (!compatibleCategories.length) return { products: [], count: 0, categories: [] };
    query = query.in("category_id", compatibleCategories.map(category => category.id));
  }
  if (filters.search) {
    const search = filters.search.replace(/[\\%_*]/g, character => "\\" + character).replace(/"/g, '\\"');
    query = query.or(["name", "sku", "brand", "material_type", "finish_color", "catalogue_attributes->>colour"]
      .map(column => column + '.ilike."%' + search + '%"').join(","));
  }
  // Classify before pagination so matching items on later pages remain discoverable.
  // Fetch only identifiers and classification fields for the group filter.
  // No group classification or pagination pass is needed for a shared kitchen.
  const scoped=filters.productIds && !group ? Promise.resolve(query.order("updated_at",{ascending:false}).order("id").range(0,filters.productIds.length-1)):null;
  // Shared plans already scope the IDs. Load their media alongside the product query.
  const loadMedia=(ids:string[])=>Promise.all([
    client.from("product_images").select("id,product_id,storage_path,asset_type,asset_metadata,is_primary")
      .eq("vendor_id", vendor.id).in("product_id", ids).order("is_primary", { ascending: false }).order("sort_order"),
    client.from("product_options").select("id,product_id,label,finish_color,image_id,sku")
      .eq("vendor_id", vendor.id).in("product_id", ids).order("sort_order"),
  ]);
  const earlyMedia=filters.sessionMedia && scoped && filters.productIds?.length
    ? loadMedia(filters.productIds) : undefined;
  const categories = checked(await categoryRequest) ?? [];
  const byCategory = new Map(categories.map(c => [c.id, c.name]));
  const showGroups = dedicated || !vendor.business_category || vendor.business_category === "Multi-category" || !!group;
  const compatibleCategories = surface
    ? categories.filter(category => categorySurfaces(category.name).includes(surface))
    : filters.studio || !showGroups ? categories : [
      ...railGroups.map(name => ({ id: "rail:" + name, name: dedicated || name === "Railing systems" ? name : "Railing · " + name })),
      ...categories,
    ];
  let matching: string[] | undefined;
  if (group) {
    matching = [];
    const lookup = query.select("id,name,sku,category_id,parentSku:catalogue_attributes->>parentSku,productType:catalogue_attributes->>productType,subcategory:catalogue_attributes->>subcategory,sourceCategory:catalogue_attributes->>category")
      .order("updated_at", { ascending: false }).order("id");
    for (let start = 0; ; start += 250) {
      const batch = checked(await lookup.range(start, start + 249)) ?? [];
      for (const row of batch) {
        if (railGroup({ ...row, category: byCategory.get(row.category_id),
          catalogue_attributes: { ...row, category: row.sourceCategory } }, dedicated) === group) matching.push(row.id);
      }
      if (batch.length < 250) break;
    }
    const page = matching.slice(offset, offset + pageSize);
    if (!page.length) return { products: [], count: matching.length, categories: compatibleCategories };
    query = client.from("products")
      .select(productFields, { count: "exact" })
      .eq("vendor_id", vendor.id).in("id", page);
  }
  const start = matching ? 0 : offset;
  const response = scoped ? await scoped : await query.order("updated_at", { ascending: false }).order("id").range(start, start + (filters.productIds?.length ?? pageSize) - 1);
  const products = checked(response) ?? [];
  const count = matching?.length ?? response.count ?? 0;
  if (!products.length) return { products: [], count, categories: compatibleCategories };
  const ids = products.map(row => row.id);
  const [assetResult, variantsResult] = await (earlyMedia ?? loadMedia(ids));
  // Resolve only in the same tenant and source document, across result pages.
  const focus = filters.productId && !filters.studio ? products[0] : null;
  const related = () => client.from("products").select("id,name,sku")
    .eq("vendor_id", vendor.id).eq("source_document_id", focus!.source_document_id)
    .eq("status","active").neq("id",focus!.id);
  const parentSku = focus?.catalogue_attributes?.parentSku;
  const parents = focus?.source_document_id && parentSku
    ? checked(await related().eq("sku",parentSku).limit(2)) : [];
  const spareParts = focus?.source_document_id && focus.sku
    ? checked(await related().eq("catalogue_attributes->>parentSku",focus.sku).order("sku")) : [];
  const included=new Set(ids);
  const stored = (checked(assetResult) ?? []).filter(a=>included.has(a.product_id));
  // Browser repeats are published atomically as secondary images by the existing RPC.
  const repeats = new Map(stored.filter(a=>a.is_primary && a.asset_metadata?.repeatPath)
    .map(a=>[a.product_id,a.asset_metadata.repeatPath]));
  const assets = stored.map(asset=>{
    // Reviewed stone-only region of the legacy Calacatta Rose room photograph.
    // Scope to the immutable image, never to a product name or another supplier.
    if(asset.id==="138024e5-b565-4f19-b677-e35a7d8a1f1d"&&!asset.asset_metadata?.sampleCrop){
      return {...asset,asset_metadata:{...asset.asset_metadata,sampleCrop:[.16,.135,.318,.106]}};
    }
    if(asset.is_primary || !asset.storage_path || repeats.get(asset.product_id)!==asset.storage_path)return asset;
    const product=products.find(p=>p.id===asset.product_id);
    const surfaces=categorySurfaces(categories.find(c=>c.id===product?.category_id)?.name??"");
    // Preview defaults only. The supplier has not calibrated these material properties.
    return {...asset,asset_type:"seamless_texture",asset_metadata:{...asset.asset_metadata,
      textureStatus:"ready",surfaces,studioMaterial:{metres:[1,1],roughness:0.55,rotation:0,metalness:0,relief:0}}};
  }).filter(asset => {
    if (!filters.studio || asset.asset_type !== "seamless_texture") return true;
    return asset.asset_metadata?.textureStatus === "ready" &&
      (!filters.surface || asset.asset_metadata?.surfaces?.includes(filters.surface));
  });
  const variants = (checked(variantsResult) ?? []).filter(v=>included.has(v.product_id));
  const media=filters.sessionMedia;
  const paths=assets.filter(a=>!media?.ids.has(a.product_id)).map(a=>a.storage_path);
  const urls = await signStorageObjects(client, "product-images", vendor.id, paths);
  return {
    count,
    categories: compatibleCategories,
    products: products.map(product => {
      const category = categories.find(item => item.id === product.category_id)?.name ?? null;
      return {
        ...product,
        parentProduct: parents?.length===1 ? parents[0] : undefined,
        spareParts: spareParts ?? [],
        status: product.status as CatalogueProduct["status"],
        category: filters.studio || !showGroups ? category : railGroup({ ...product, category }, dedicated) ?? category,
        compatibleSurfaces: categorySurfaces(category ?? ""),
        variants: variants.filter(variant => variant.product_id === product.id),
        assets: assets.filter(asset => asset.product_id === product.id).map(asset => ({
          id: asset.id, asset_type: asset.asset_type as CatalogueProduct["assets"][number]["asset_type"],
          asset_metadata: asset.asset_metadata, is_primary: asset.is_primary,
          url: media?.ids.has(product.id)
            ? "/api/session/"+encodeURIComponent(media.token)+"/media/"+asset.id
            : urls.get(asset.storage_path) ?? null,
        })),
      };
    }),
  };
}
