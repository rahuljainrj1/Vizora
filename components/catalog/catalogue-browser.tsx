"use client";

/* eslint-disable @next/next/no-img-element -- Workspace product images use private signed URLs. */

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Grid2X2, List, Package, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { EmptyState } from "@/components/app/workspace-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useIsMobile } from "@/hooks/use-mobile";
import type { ProductImage, ProductWithImages } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { CatalogLibraryItem } from "./catalog-library";

const pageSize = 24;
const facets = [
  { key: "material", label: "Material", value: (product: ProductWithImages) => product.material_type?.trim() },
  { key: "finish", label: "Colour or finish", value: (product: ProductWithImages) => product.finish_color?.trim() },
  { key: "category", label: "Category", value: (product: ProductWithImages) => product.category?.name },
  { key: "brand", label: "Brand", value: (product: ProductWithImages) => (product.brand || product.manufacturer)?.trim() },
] as const;
type Facet = typeof facets[number]["key"];
type Filters = Record<Facet, string[]>;
type Entries = Record<string, { note: string; status: "shortlisted" | "confirmed" }>;
const emptyFilters: Filters = { material: [], finish: [], category: [], brand: [] };

export function CatalogueImage({ image, className, alt = "" }: { image?: ProductImage; className?: string; alt?: string }) {
  return <span className={cn("relative grid w-full place-items-center overflow-hidden bg-surface-card text-muted", className)}>
    <Package className="size-6" aria-hidden="true" />
    {image && <img key={image.public_url} src={image.public_url} alt={alt} loading="lazy"
      className="absolute inset-0 size-full object-cover" onError={event => { event.currentTarget.hidden = true; }} />}
  </span>;
}

function primaryImage(product: ProductWithImages) {
  return product.images.find(image => image.is_primary) ?? product.images[0];
}

function updateUrl(changes: Record<string, string | string[]>, replace = false) {
  const url = new URL(window.location.href);
  for (const [key, values] of Object.entries(changes)) {
    url.searchParams.delete(key);
    for (const value of [values].flat()) if (value) url.searchParams.append(key, value);
  }
  if (url.href !== window.location.href) {
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }
}

export function CatalogueBrowser({ item, actions, engagement, busy, onShare }: {
  item: CatalogLibraryItem;
  actions: ReactNode;
  engagement: ReactNode;
  busy: boolean;
  onShare: (ids: string[]) => Promise<boolean>;
}) {
  const params = useSearchParams();
  const mobile = useIsMobile();
  const storageKey = `vizora-selection:${item.catalog.id}`;
  const search = params.get("q") ?? "";
  const [input, setInput] = useState<{ base: string; value: string }>();
  const [layout, setLayout] = useState(() => {
    try { return localStorage.getItem("vizora-catalogue-view") === "list" ? "list" : "grid"; } catch { return "grid"; }
  });
  const [entries, setEntries] = useState<Entries>(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? "{}");
      return stored && typeof stored === "object" && !Array.isArray(stored) ? stored as Entries : {};
    } catch {
      return {};
    }
  });
  const [trayOpen, setTrayOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [draft, setDraft] = useState<Filters | null>(null);
  const [preview, setPreview] = useState<{ id: string; imageId?: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const searchValue = input?.base === search ? input.value : search;
  const sort = params.get("sort") ?? "";
  const filters: Filters = {
    material: params.getAll("material"), finish: params.getAll("finish"), category: params.getAll("category"), brand: params.getAll("brand"),
  };
  const activeCount = Object.values(filters).flat().length;
  const selected = item.products.filter(product => entries[product.id]);
  const activeProduct = item.products.find(product => product.id === preview?.id);
  const query = search.trim().toLowerCase();
  const matchingSearch = item.products.filter(product => {
    const attributes = product.catalogue_attributes;
    const values = attributes && typeof attributes === "object" && !Array.isArray(attributes) ? Object.values(attributes) : [];
    return [product.name, product.sku, ...facets.map(facet => facet.value(product)), ...(product.tags ?? []), ...values]
      .some(value => typeof value === "string" && value.toLowerCase().includes(query));
  });
  const matchFilters = (product: ProductWithImages, values: Filters, excluded?: Facet) =>
    facets.every(({ key, value }) => key === excluded || !values[key].length || values[key].includes(value(product) ?? ""));
  const results = matchingSearch.filter(product => matchFilters(product, filters));
  if (sort === "name") results.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "newest") results.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize));
  const page = Math.min(pageCount, Math.max(1, Math.floor(Number(params.get("page")) || 1)));
  const visible = results.slice((page - 1) * pageSize, page * pageSize);
  const activeIndex = results.findIndex(product => product.id === activeProduct?.id);

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && inputRef.current?.getClientRects().length) {
        event.preventDefault();
        inputRef.current.focus();
      }
    }
    function cancelSearch() { clearTimeout(searchTimer.current); setInput(undefined); }
    window.addEventListener("keydown", focusSearch);
    window.addEventListener("popstate", cancelSearch);
    return () => {
      window.removeEventListener("keydown", focusSearch);
      window.removeEventListener("popstate", cancelSearch);
      clearTimeout(searchTimer.current);
    };
  }, []);

  useEffect(() => {
    try { sessionStorage.setItem(storageKey, JSON.stringify(entries)); } catch { /* Storage can be disabled. */ }
  }, [entries, storageKey]);

  function searchFor(value: string) {
    clearTimeout(searchTimer.current);
    setInput({ base: search, value });
    if (!value) updateUrl({ q: "", page: "" }, true);
    else searchTimer.current = setTimeout(() => updateUrl({ q: value, page: "" }, true), 250);
  }

  function toggleProduct(id: string) {
    setEntries(current => {
      if (!current[id]) return { ...current, [id]: { note: "", status: "shortlisted" } };
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  function filterControls(values: Filters, change: (filters: Filters) => void) {
    return facets.map(({ key, label, value }) => {
      const options = [...new Set(item.products.flatMap(product => value(product) || []))].sort((a, b) => a.localeCompare(b));
      const counts = new Map<string, number>();
      for (const product of matchingSearch) {
        const option = value(product);
        if (option && matchFilters(product, values, key)) counts.set(option, (counts.get(option) ?? 0) + 1);
      }
      if (!options.length) return null;
      return <fieldset key={key} className="min-w-0">
        <legend className="mb-1 text-sm font-semibold">{label}</legend>
        <div className="max-h-52 overflow-auto">
          {options.map(option => {
            const checked = values[key].includes(option);
            const count = counts.get(option) ?? 0;
            return <label key={option} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm has-disabled:cursor-default has-disabled:text-muted">
              <input type="checkbox" className="size-4 shrink-0 accent-accent" checked={checked} disabled={!checked && count === 0}
                onChange={() => change({ ...values, [key]: checked ? values[key].filter(entry => entry !== option) : [...values[key], option] })} />
              <span className="min-w-0 flex-1 break-words">{option}</span><span className="text-xs tabular-nums text-muted">{count}</span>
            </label>;
          })}
        </div>
      </fieldset>;
    });
  }

  const selectionText = `Selection (${selected.length})`;
  const draftCount = draft ? matchingSearch.filter(product => matchFilters(product, draft)).length : 0;
  return <section aria-labelledby="catalogue-title" className="mx-auto grid max-w-[100rem] gap-4 bg-canvas px-4 py-4 pb-24 md:px-6 md:pb-6">
    <header className="grid gap-3">
      <Button asChild size="sm" variant="ghost" className="w-fit"><Link href="/catalogue"><ArrowLeft size={16} aria-hidden="true" /> Saved catalogues</Link></Button>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="catalogue-title" className="min-w-0 break-words text-2xl font-semibold tracking-tight">{item.coverTitle}</h2>
        <Button className="lg:hidden" onClick={() => setTrayOpen(true)}>{selectionText}</Button>
      </div>
      <details className="rounded-panel border border-hairline bg-surface-soft">
        <summary className="flex min-h-11 cursor-pointer list-none items-center px-4 text-sm font-medium">Catalogue details and sharing</summary>
        <div className="grid gap-3 border-t border-hairline p-4">
          <p className="text-sm text-muted">{item.description}</p>
          <div className="flex flex-wrap gap-2">{actions}</div>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{engagement}</div>
        </div>
      </details>
    </header>

    <Card className="sticky top-14 z-20 grid gap-2 p-2 sm:p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:min-w-40 sm:flex-1">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <Input ref={inputRef} value={searchValue} onChange={event => searchFor(event.target.value)} aria-label="Search products in this catalogue" placeholder="Search products…" className="min-h-11 px-10" />
          {searchValue && <Button variant="ghost" size="icon" className="absolute right-0 top-0 border-transparent bg-transparent" aria-label="Clear search" onClick={() => { searchFor(""); inputRef.current?.focus(); }}><X size={16} /></Button>}
        </div>
        <Button size="sm" variant="outline" className="lg:hidden" onClick={() => setDraft(filters)}><SlidersHorizontal size={16} aria-hidden="true" /> Filters{activeCount ? ` (${activeCount})` : ""}</Button>
        <Select aria-label="Sort products" className="min-h-11 min-w-0 flex-1 sm:w-auto sm:flex-none" value={sort} onChange={event => updateUrl({ sort: event.target.value, page: "" })}>
          <option value="">Catalogue order</option><option value="newest">Newest</option><option value="name">Name A–Z</option>
        </Select>
        <div role="group" aria-label="Product layout" className="flex gap-1">
          {([{ value: "grid", icon: Grid2X2 }, { value: "list", icon: List }] as const).map(({ value, icon: Icon }) =>
            <Button key={value} size="icon" variant={layout === value ? "default" : "outline"} aria-label={`Show ${value} view`} aria-pressed={layout === value} onClick={() => {
              setLayout(value);
              try { localStorage.setItem("vizora-catalogue-view", value); } catch { /* Storage can be disabled. */ }
            }}><Icon size={16} aria-hidden="true" /></Button>)}
        </div>
        <Button className="hidden lg:inline-flex" onClick={() => setTrayOpen(true)}>{selectionText}</Button>
      </div>
      {activeCount > 0 && <div className="flex gap-2 overflow-x-auto">
        {facets.flatMap(({ key }) => filters[key].map(value => <Button key={`${key}:${value}`} size="sm" variant="secondary"
          onClick={() => updateUrl({ [key]: filters[key].filter(entry => entry !== value), page: "" })}>{value} <X size={14} aria-hidden="true" /><span className="sr-only">Remove filter</span></Button>))}
        <Button size="sm" variant="ghost" onClick={() => updateUrl({ ...emptyFilters, page: "" })}>Clear filters</Button>
      </div>}
    </Card>

    <div className="grid min-w-0 gap-4 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <aside className="hidden lg:block">
        <Card className="grid gap-4 p-4">
          <h3 className="text-sm font-semibold">Filters</h3>
          {filterControls(filters, values => updateUrl({ ...values, page: "" }))}
          {!facets.some(({ value }) => item.products.some(value)) && <p className="text-sm text-muted">No product attributes available.</p>}
        </Card>
      </aside>
      <div className="grid min-w-0 content-start gap-4">
        <p role="status" className="text-sm text-muted">{results.length} {results.length === 1 ? "product" : "products"}</p>
        {visible.length ? <ul className={cn("grid gap-4", layout === "grid" && "grid-cols-2 md:grid-cols-3 xl:grid-cols-4")}>
          {visible.map(product => {
            const checked = Boolean(entries[product.id]);
            return <li key={product.id} className="min-w-0">
              <Card className={cn("relative h-full overflow-hidden", checked && "ring-2 ring-accent")}>
                <button type="button" onClick={() => setPreview({ id: product.id })} className={cn("group h-full w-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring", layout === "list" && "flex items-center")}>
                  <CatalogueImage image={primaryImage(product)} className={layout === "list" ? "aspect-square w-24 shrink-0" : "aspect-[4/3]"} />
                  <span className={cn("block min-w-0 p-3", layout === "list" && "flex-1 pr-14")}>
                    <span className="block truncate text-sm font-semibold group-hover:underline" title={product.name}>{product.name}</span>
                    <span className="mt-1 block truncate text-xs text-muted">{[product.sku, product.brand || product.manufacturer].filter(Boolean).join(" · ") || product.category?.name}</span>
                    <span className="mt-2 flex flex-wrap gap-1">
                      {[...new Set([product.material_type, product.finish_color].filter(Boolean))].map(value => <Badge key={value} className="max-w-full" variant="outline"><span className="truncate">{value}</span></Badge>)}
                    </span>
                  </span>
                </button>
                <Button size="icon" variant={checked ? "default" : "outline"} className="absolute right-2 top-2" aria-label={`${checked ? "Remove" : "Select"} ${product.name}`} aria-pressed={checked} onClick={() => toggleProduct(product.id)}>
                  {checked ? <Check size={17} aria-hidden="true" /> : <span aria-hidden="true" className="size-4 rounded border border-current" />}
                </Button>
              </Card>
            </li>;
          })}
        </ul> : <EmptyState icon={<Package size={20} aria-hidden="true" />} title={item.products.length ? "No matching products" : "No products in this catalogue"}
          description={search ? `No results for “${search}”.` : item.products.length ? "Try removing a filter." : "Products will appear here when added to the catalogue."}
          action={(activeCount > 0 || search) && <Button variant="outline" onClick={() => { searchFor(""); updateUrl({ ...emptyFilters, q: "", page: "" }); }}>Clear search and filters</Button>} />}
        {pageCount > 1 && <nav aria-label="Product pages" className="flex flex-wrap items-center justify-end gap-2">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => updateUrl({ page: String(page - 1) })}>Previous</Button>
          <span className="text-sm text-muted">{page} of {pageCount}</span>
          <Button size="sm" variant="outline" disabled={page === pageCount} onClick={() => updateUrl({ page: String(page + 1) })}>Next</Button>
        </nav>}
      </div>
    </div>

    {selected.length > 0 && <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-hairline bg-surface-soft px-4 py-2 pb-[max(.5rem,env(safe-area-inset-bottom))] md:hidden">
      <span className="text-sm font-semibold">{selected.length} selected</span><Button size="sm" onClick={() => setTrayOpen(true)}>Review selection</Button>
    </div>}

    <Sheet open={draft !== null} onOpenChange={open => { if (!open) setDraft(null); }}>
      <SheetContent side="bottom" className="grid max-h-[85dvh] gap-4 overflow-y-auto bg-surface-soft p-4">
        <SheetHeader className="pr-10 text-left"><SheetTitle>Filter products</SheetTitle><SheetDescription>Choose attributes to narrow this catalogue.</SheetDescription></SheetHeader>
        {draft && <>
          {filterControls(draft, setDraft)}
          <div className="sticky bottom-0 flex gap-2 bg-surface-soft py-2">
            <Button variant="outline" onClick={() => setDraft(emptyFilters)}>Reset</Button>
            <Button className="flex-1" onClick={() => { updateUrl({ ...draft, page: "" }); setDraft(null); }}>Show {draftCount} {draftCount === 1 ? "result" : "results"}</Button>
          </div>
        </>}
      </SheetContent>
    </Sheet>

    <Sheet open={trayOpen} onOpenChange={setTrayOpen}>
      <SheetContent side={mobile ? "bottom" : "right"} className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden bg-surface-soft p-0 md:max-h-none">
        <SheetHeader className="border-b border-hairline p-4 pr-12 text-left"><SheetTitle>{selectionText}</SheetTitle>
          <SheetDescription>{selected.length ? "Notes and quote status stay in this browser tab." : "Select products to build a shortlist."}</SheetDescription></SheetHeader>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {selected.map(product => <Card key={product.id} className="grid gap-2 p-3">
            <div className="flex items-center gap-2">
              <CatalogueImage image={primaryImage(product)} className="size-12 shrink-0 rounded-control" />
              <p className="min-w-0 flex-1 break-words text-sm font-semibold">{product.name}</p>
              <Button variant="ghost" size="icon" aria-label={`Remove ${product.name}`} onClick={() => toggleProduct(product.id)}><X size={16} /></Button>
            </div>
            <Select aria-label={`Quote status for ${product.name}`} value={entries[product.id].status} onChange={event => {
              const status = event.target.value === "confirmed" ? "confirmed" : "shortlisted";
              setEntries(current => ({ ...current, [product.id]: { ...current[product.id], status } }));
            }}><option value="shortlisted">Shortlisted</option><option value="confirmed">Confirmed for quote</option></Select>
            <Textarea aria-label={`Note for ${product.name}`} placeholder="Add a note" value={entries[product.id].note} onChange={event => {
              const note = event.target.value;
              setEntries(current => ({ ...current, [product.id]: { ...current[product.id], note } }));
            }} />
          </Card>)}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-hairline p-4">
          {selected.length > 0 ? <Button variant="outline" disabled={busy} onClick={() => setConfirmClear(true)}>Clear all</Button>
            : <Button variant="outline" onClick={() => setTrayOpen(false)}>Browse items</Button>}
          {selected.length > 0 && <Button className="flex-1" loading={busy} onClick={async () => {
            if (await onShare(selected.map(product => product.id))) setTrayOpen(false);
          }}>Share selection</Button>}
        </div>
      </SheetContent>
    </Sheet>

    <Dialog open={confirmClear} onOpenChange={setConfirmClear}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Clear this selection?</DialogTitle>
          <DialogDescription>This removes all selected items and their notes from this tab.</DialogDescription></DialogHeader>
        <div className="flex justify-end gap-2 p-4">
          <Button variant="outline" onClick={() => setConfirmClear(false)}>Cancel</Button>
          <Button variant="danger" onClick={() => { setEntries({}); setConfirmClear(false); }}>Clear selection</Button>
        </div>
      </DialogContent>
    </Dialog>

    <Dialog open={Boolean(activeProduct)} onOpenChange={open => { if (!open) setPreview(null); }}>
      {activeProduct && <DialogContent className="max-w-3xl">
        <DialogHeader><DialogTitle>{activeProduct.name}</DialogTitle><DialogDescription>{activeProduct.sku || activeProduct.category?.name || "Product details"}</DialogDescription></DialogHeader>
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
          <div className="min-w-0">
            <CatalogueImage image={activeProduct.images.find(image => image.id === preview?.imageId) ?? primaryImage(activeProduct)} alt={activeProduct.name} className="aspect-[4/3] rounded-panel" />
            {activeProduct.images.length > 1 && <div className="mt-2 flex gap-2 overflow-x-auto">
              {activeProduct.images.map((image, index) => <button key={image.id} type="button" className="shrink-0 overflow-hidden rounded-control focus-visible:outline-2 focus-visible:outline-focus-ring"
                aria-label={`Show image ${index + 1}`} aria-pressed={(preview?.imageId ?? primaryImage(activeProduct)?.id) === image.id} onClick={() => setPreview({ id: activeProduct.id, imageId: image.id })}>
                <CatalogueImage image={image} className="size-14" />
              </button>)}
            </div>}
          </div>
          <div className="grid content-start gap-3">
            <dl className="grid gap-2 text-sm">
              {facets.map(({ key, label, value }) => value(activeProduct) && <div key={key} className="flex justify-between gap-2 border-b border-hairline pb-2"><dt className="text-muted">{label}</dt><dd className="text-right font-medium">{value(activeProduct)}</dd></div>)}
            </dl>
            {activeProduct.description && <p className="whitespace-pre-line break-words text-sm text-body">{activeProduct.description}</p>}
            <Button variant={entries[activeProduct.id] ? "outline" : "default"} onClick={() => toggleProduct(activeProduct.id)}>
              {entries[activeProduct.id] ? "Remove from selection" : "Add to selection"}
            </Button>
            {entries[activeProduct.id] && <Button variant="ghost" onClick={() => { setPreview(null); setTrayOpen(true); }}>Add note</Button>}
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={activeIndex < 1} onClick={() => setPreview({ id: results[activeIndex - 1].id })}><ChevronLeft size={16} aria-hidden="true" /> Previous</Button>
              <Button size="sm" variant="outline" disabled={activeIndex < 0 || activeIndex >= results.length - 1} onClick={() => setPreview({ id: results[activeIndex + 1].id })}>Next <ChevronRight size={16} aria-hidden="true" /></Button>
            </div>
          </div>
        </div>
      </DialogContent>}
    </Dialog>
  </section>;
}
