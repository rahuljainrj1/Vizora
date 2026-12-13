import { loadCatalogueOption } from "@/lib/product-assets/catalogue-materials";
import type { CatalogueReference, MaterialAsset } from "@/lib/product-assets/materials";
import type { CatalogueSelection, FinishField } from "./designs";

async function withSnapshots<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("vizora-studio-materials", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("snapshots");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction("snapshots", mode);
      const request = operation(transaction.objectStore("snapshots"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? new Error("Material storage was interrupted."));
    });
  } finally {
    database.close();
  }
}

async function freezeMap(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("A material texture could not be downloaded.");
  const blob = await response.blob();
  const image = await createImageBitmap(blob);
  image.close();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function captureSelection(
  workspaceId: string, designId: string, surface: FinishField, reference: CatalogueReference, signal: AbortSignal,
): Promise<CatalogueSelection> {
  const option = await loadCatalogueOption(surface, reference, signal);
  if (!option) throw new Error("This finish is no longer available for this surface.");
  const { product, material, variant } = option;
  console.table({
  product: product.name,
  maps: Object.keys(material.maps).join(", "),
  metres: material.metres.join(" × "),
  roughness: material.roughness,
  relief: material.relief,
});
  const maps = await Promise.all(Object.entries(material.maps).map(async ([role, url]) =>
    [role, await freezeMap(url, signal)] as const));
  signal.throwIfAborted();
  const id = crypto.randomUUID();
  const frozen: MaterialAsset = { ...material, maps: { ...material.maps, ...Object.fromEntries(maps) } };
  await withSnapshots("readwrite", (store) => store.add(frozen, [workspaceId, id]));
  return {
    ...option.reference,
    snapshot: {
      id, designId, surfaceId: surface, selectedAt: new Date().toISOString(),
      name: product.name, sku: product.sku ?? "", variant: variant?.label ?? null,
      brand: product.brand, manufacturer: product.manufacturer, collection: product.collection,
      description: product.description, dimensions: product.catalogue_attributes?.dimensions ?? null,
      material: product.material_type, finish: product.catalogue_attributes?.finish ?? null,
    },
  };
}

export async function resolveSelection(
  workspaceId: string, surface: FinishField, selection: CatalogueSelection, signal: AbortSignal,
): Promise<MaterialAsset | null> {
  const { snapshot } = selection;
  if (!snapshot) return (await loadCatalogueOption(surface, selection, signal))?.material ?? null;
  if (snapshot.surfaceId !== surface) return null;
  const material = await withSnapshots<MaterialAsset | undefined>("readonly", (store) =>
    store.get([workspaceId, snapshot.id]));
  return material?.identity.kind === "catalogue" && material.id === selection.materialId
    && material.identity.productId === selection.productId && material.identity.variantId === selection.variantId
    && material.surfaces.includes(surface) ? material : null;
}
