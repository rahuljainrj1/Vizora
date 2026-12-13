"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { CatalogueProduct, ProductPage } from "@/lib/catalogue/types";
import { catalogueOptions, loadCataloguePage, type CatalogueFilters } from "@/lib/product-assets/catalogue-materials";
import type { CatalogueReference } from "@/lib/product-assets/materials";
import type { FinishField } from "./designs";

function ProductDetails({ product }: { product: CatalogueProduct }) {
  const rows = [
    ["SKU", product.sku], ["Brand", product.brand], ["Collection", product.collection],
    ["Dimensions", product.catalogue_attributes?.dimensions],
    ["Material", product.material_type], ["Finish", product.catalogue_attributes?.finish || product.finish_color],
    ["Manufacturer", product.manufacturer],
  ];
  return (
    <details className="text-caption">
      <summary className="cursor-pointer font-medium">Details for {product.name}</summary>
      {product.description && <p className="mt-2">{product.description}</p>}
      <dl className="mt-2 grid gap-1">
        {rows.filter(([, value]) => value).map(([label, value]) => (
          <div key={label} className="flex flex-wrap gap-x-2"><dt className="font-medium">{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
    </details>
  );
}

export function CatalogueFinishes({ surface, selected, pending, onSelect }: {
  surface: FinishField;
  selected?: CatalogueReference;
  pending: boolean;
  onSelect: (reference: CatalogueReference) => void;
}) {
  const [offset, setOffset] = useState(0);
  const [retry, setRetry] = useState(0);
  const [filters, setFilters] = useState<CatalogueFilters>({});
  const [result, setResult] = useState<{ key: string; page?: ProductPage }>();
  const [categories, setCategories] = useState<ProductPage["categories"]>([]);
  const key = JSON.stringify([offset, retry, filters]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      loadCataloguePage(surface, offset, controller.signal, filters)
        .then((page) => {
          if (controller.signal.aborted) return;
          setResult({ key, page });
          setCategories(page.categories);
        })
        .catch(() => {
          if (!controller.signal.aborted) setResult({ key });
        });
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [surface, offset, key, filters]);

  function setFilter(field: keyof CatalogueFilters, value: string) {
    setOffset(0);
    setFilters((current) => ({ ...current, [field]: value }));
  }

  const page = result?.key === key ? result.page : undefined;
  return (
    <div className="grid gap-2">
      <Input aria-label="Search catalogue" placeholder="Search name or SKU" value={filters.search ?? ""} maxLength={120}
        onChange={(event) => setFilter("search", event.target.value)} />
      <Input aria-label="Filter by brand" placeholder="Brand" value={filters.brand ?? ""} maxLength={500}
        onChange={(event) => setFilter("brand", event.target.value)} />
      <Input aria-label="Filter by material type" placeholder="Material type" value={filters.material ?? ""} maxLength={500}
        onChange={(event) => setFilter("material", event.target.value)} />
      <Select aria-label="Filter by category" value={filters.category ?? ""} onChange={(event) => setFilter("category", event.target.value)}>
        <option value="">All compatible categories</option>
        {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </Select>
      {result?.key !== key && <p role="status" className="text-caption text-muted">Loading catalogue finishes…</p>}
      {result?.key === key && !page && <div className="grid gap-2 text-caption" role="alert">
        Catalogue finishes could not be loaded.
        <Button type="button" size="sm" variant="outline" onClick={() => setRetry(retry + 1)}>Retry catalogue</Button>
      </div>}
      {page && !page.products.length && <p className="text-caption text-muted">No matching catalogue products for this surface.</p>}
      {page?.products.map((product) => {
        const options = catalogueOptions(product, surface);
        const image = product.assets.find(({ asset_type, url }) =>
          url && (asset_type === "photograph" || asset_type === "material_sample"))?.url ?? options[0]?.material.maps.albedo;
        return (
          <article key={product.id} className="grid gap-2 rounded-control border border-hairline p-2.5 text-detail">
            <div className="flex gap-2">
              {/* Signed catalogue images are loaded directly from their authorized URLs. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {image && <img src={image} alt={product.name} loading="lazy" className="size-14 shrink-0 rounded border border-hairline object-cover" />}
              <div>
                <p className="font-semibold">{product.name}</p>
                <p className="text-caption text-muted">{[product.brand || product.manufacturer, product.collection, product.sku].filter(Boolean).join(" · ")}</p>
                <p className="text-caption text-muted">{[product.material_type, product.catalogue_attributes?.finish || product.finish_color].filter(Boolean).join(" · ")}</p>
              </div>
            </div>
            <ProductDetails product={product} />
            {!options.length && <p className="text-caption text-muted">Unavailable in 3D. Requires texture preparation.</p>}
            {options.map(({ reference, material, variant, asset }) => {
              const applied = selected?.materialId === material.id && selected.productId === product.id && selected.variantId === reference.variantId;
              return (
                <div key={material.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2">
                  <div className="flex min-w-0 items-start gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {image !== material.maps.albedo && <img src={material.maps.albedo} alt="" loading="lazy"
                      className="size-9 shrink-0 rounded border border-hairline object-cover" />}
                    <details className="min-w-0 text-caption">
                      <summary className="cursor-pointer">{variant?.label ?? "Material asset"}</summary>
                      <p className="break-all">Asset {asset.id}</p>
                      {asset.asset_metadata.sourceDocumentId && <p className="break-all">Source document {asset.asset_metadata.sourceDocumentId}</p>}
                      {asset.asset_metadata.sourcePage && <p>Source page {asset.asset_metadata.sourcePage}</p>}
                      <p>Texture size {material.metres.join(" × ")} m</p>
                    </details>
                  </div>
                  <Button type="button" size="sm" variant={applied ? "outline" : "default"} disabled={applied || pending}
                    aria-label={applied ? `${material.label} applied` : `Apply ${material.label}`}
                    onClick={() => onSelect(reference)}>{applied ? "Applied" : "Apply"}</Button>
                </div>
              );
            })}
          </article>
        );
      })}
      {page && (offset > 0 || offset + page.products.length < page.count) && <div className="flex justify-between gap-2">
        <Button type="button" size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 24))}>Previous</Button>
        <Button type="button" size="sm" variant="outline" disabled={offset + page.products.length >= page.count} onClick={() => setOffset(offset + page.products.length)}>Next</Button>
      </div>}
    </div>
  );
}
