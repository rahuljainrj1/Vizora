"use client";

/* eslint-disable @next/next/no-img-element -- Workspace product images use private signed URLs. */

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, Grid2X2, Info, List, Package, Search, Settings2, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { EmptyState } from "@/components/app/workspace-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/option-select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ProductImage, ProductWithImages } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { CatalogLibraryItem } from "./catalog-library";

const pageSize = 24;
const catalogueDateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });
const sortOptions = [
  { value: "catalogue", label: "Catalogue order" },
  { value: "newest", label: "Newest" },
  { value: "name", label: "Name A–Z" },
];
const layoutOptions = [{ value: "list", label: "List view", icon: List }, { value: "grid", label: "Grid view", icon: Grid2X2 }] as const;
const facets = [
  { key: "material", label: "Material", value: (product: ProductWithImages) => product.material_type?.trim() },
  { key: "finish", label: "Colour or finish", value: (product: ProductWithImages) => product.finish_color?.trim() },
  { key: "category", label: "Category", value: (product: ProductWithImages) => product.category?.name },
  { key: "brand", label: "Brand", value: (product: ProductWithImages) => (product.brand || product.manufacturer)?.trim() },
] as const;
type Facet = typeof facets[number]["key"];
type Filters = Record<Facet, string[]>;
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

export function CatalogueBrowser({ item, actions, headerAction, engagement }: {
  item: CatalogLibraryItem;
  actions: ReactNode;
  headerAction: ReactNode;
  engagement: ReactNode;
}) {
  const params = useSearchParams();
  const search = params.get("q") ?? "";
  const [input, setInput] = useState<{ base: string; value: string }>();
  const [layout, setLayout] = useState(() => {
    try { return localStorage.getItem("vizora-catalogue-view") === "list" ? "list" : "grid"; } catch { return "grid"; }
  });
  const [informationOpen, setInformationOpen] = useState(false);
  const [draft, setDraft] = useState<Filters | null>(null);
  const [preview, setPreview] = useState<{ id: string; imageId?: string } | null>(null);
  const productScroll = useRef<HTMLElement>(null);
  const contentScroll = useRef<HTMLDivElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const previewOpener = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const searchValue = input?.base === search ? input.value : search;
  const sortParam = params.get("sort");
  const sort = sortParam === "name" || sortParam === "newest" ? sortParam : "catalogue";
  const filters: Filters = {
    material: params.getAll("material"), finish: params.getAll("finish"), category: params.getAll("category"), brand: params.getAll("brand"),
  };
  const activeCount = Object.values(filters).flat().length;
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
  const activeIndex = results.findIndex(product => product.id === preview?.id);
  const activeProduct = results[activeIndex];
  const productOpen = Boolean(activeProduct);
  const resultParams = params.toString();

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
    if (productOpen) detailHeading.current?.focus();
  }, [productOpen]);

  useEffect(() => {
    productScroll.current?.scrollTo({ top: 0 });
    contentScroll.current?.scrollTo({ top: 0 });
  }, [resultParams]);

  function closeProduct() {
    setPreview(null);
    requestAnimationFrame(() => {
      const opener = previewOpener.current;
      if (opener?.isConnected) opener.focus();
      else inputRef.current?.focus();
    });
  }

  function changeSort(value: string) {
    updateUrl({ sort: value === "catalogue" ? "" : value, page: "" });
  }

  function changeLayout(value: string) {
    const next = value === "list" ? "list" : "grid";
    setLayout(next);
    try { localStorage.setItem("vizora-catalogue-view", next); } catch { /* Storage can be disabled. */ }
  }

  function searchFor(value: string) {
    clearTimeout(searchTimer.current);
    setInput({ base: search, value });
    if (!value) updateUrl({ q: "", page: "" }, true);
    else searchTimer.current = setTimeout(() => updateUrl({ q: value, page: "" }, true), 250);
  }

  function filterControls(values: Filters, change: (filters: Filters) => void, scope: string) {
    return facets.map(({ key, label, value }) => {
      const options = [...new Set(item.products.flatMap(product => value(product) || []))].sort((a, b) => a.localeCompare(b));
      const counts = new Map<string, number>();
      for (const product of matchingSearch) {
        const option = value(product);
        if (option && matchFilters(product, values, key)) counts.set(option, (counts.get(option) ?? 0) + 1);
      }
      if (!options.length) return null;
      return <fieldset key={key} className="min-w-0">
        <legend className="mb-1 text-detail font-semibold">{label}</legend>
        <div>
          {options.map((option, index) => {
            const checked = values[key].includes(option);
            const count = counts.get(option) ?? 0;
            const id = `${scope}-${key}-${index}`;
            return <label key={option} htmlFor={id} className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-control px-1.5 text-label hover:bg-surface-card has-disabled:cursor-default has-disabled:text-muted">
              <Checkbox id={id} checked={checked} disabled={!checked && count === 0}
                onCheckedChange={next => change({ ...values, [key]: next === true ? [...values[key], option] : values[key].filter(entry => entry !== option) })} />
              <span className="min-w-0 flex-1 break-words">{option}</span>
              <span aria-hidden="true" className="text-caption tabular-nums text-muted">{count}</span>
            </label>;
          })}
        </div>
      </fieldset>;
    });
  }

  const hasFilters = facets.some(({ value }) => item.products.some(value));
  const catalogueName = item.catalog.title?.trim() || item.coverTitle;
  const createdAt = item.catalog.created_at;
  const createdDate = new Date(createdAt);
  const createdLabel = Number.isNaN(createdDate.getTime()) ? null : catalogueDateFormat.format(createdDate);
  const catalogueInformation = <>
    <dl className="grid min-w-0 gap-2 text-detail">
      <div>
        <dt className="text-caption text-muted">Catalogue name</dt>
        <dd className="font-medium [overflow-wrap:anywhere]">{catalogueName}</dd>
      </div>
      {createdLabel && <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <dt className="text-caption text-muted">Created</dt>
        <dd><time dateTime={createdAt}>{createdLabel}</time></dd>
      </div>}
    </dl>
    {item.description && <p className="text-detail leading-6 text-muted [overflow-wrap:anywhere]">{item.description}</p>}
    <div className="grid grid-cols-2 gap-2">{engagement}</div>
    <div className="flex min-w-0 flex-wrap gap-2 desktop:grid desktop:[&>*]:w-full desktop:[&>*]:min-w-0 desktop:[&>*]:whitespace-normal desktop:[&>*]:px-2 desktop:[&>*]:text-center desktop:[&_svg]:shrink-0">{actions}</div>
  </>;
  const draftCount = draft ? matchingSearch.filter(product => matchFilters(product, draft)).length : 0;
  return <section aria-labelledby="catalogue-title" className="vizora-workspace-screen flex vizora-workspace-height min-w-0 flex-col overflow-hidden bg-[var(--bg-page)] text-caption leading-[1.45] text-ink">
    <header className="@container shrink-0 border-b border-hairline bg-[var(--bg-page)] vizora-page-gutter py-3">
      <div className="grid min-w-0 gap-1.5 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)_auto] @3xl:items-center @3xl:gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button asChild size="icon" variant="ghost" className="size-[30px] min-h-[30px] shrink-0 rounded-full border border-hairline bg-surface-soft"><Link href="/catalogue" aria-label="Back to saved catalogues"><ArrowLeft size={15} aria-hidden="true" /></Link></Button>
          <div className="min-w-0 flex-1">
            <p className="text-caption font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">Catalogue</p>
            <h2 id="catalogue-title" className="truncate text-h3 font-semibold leading-[1.2] tracking-[-0.02em] text-[var(--ink-primary)]" title={catalogueName}>{catalogueName}</h2>
          </div>
          <Button size="icon" variant="ghost" className="shrink-0 bg-transparent desktop:hidden" aria-label="Catalogue information" title="Catalogue information"
            aria-expanded={informationOpen} aria-controls="catalogue-information" onClick={() => setInformationOpen(open => !open)}>
            <Info size={16} aria-hidden="true" />
          </Button>
          <div className="shrink-0 @3xl:hidden">{headerAction}</div>
        </div>
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <div className="relative min-w-0 flex-1">
            <Search size={14} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
            <Input ref={inputRef} value={searchValue} onChange={event => searchFor(event.target.value)} aria-label="Search products in this catalogue" placeholder="Search products…" className={cn("h-[30px] min-h-0 rounded-full border-[var(--border-input)] bg-surface-soft py-0 pl-9 text-reading shadow-none focus-visible:ring-1 focus-visible:ring-[var(--accent-tan)]", searchValue && "pr-11")} />
            {searchValue && <Button variant="ghost" size="icon" className="absolute right-0 top-0 border-transparent bg-transparent" aria-label="Clear search" onClick={() => { searchFor(""); inputRef.current?.focus(); }}><X size={16} /></Button>}
          </div>
          {hasFilters && <Popover open={draft !== null} onOpenChange={open => setDraft(open ? filters : null)}>
            <PopoverTrigger asChild>
              <Button size="sm" variant={activeCount ? "secondary" : "outline"} className="w-11 shrink-0 px-0 sm:w-auto sm:px-3 desktop:hidden" aria-label={activeCount ? `Filters (${activeCount})` : "Filters"} title="Filters">
                <SlidersHorizontal size={16} aria-hidden="true" />
                {activeCount > 0 && <span aria-hidden="true" className="size-1.5 rounded-full bg-accent sm:hidden" />}
                <span className="hidden text-caption font-semibold sm:inline">Filters{activeCount ? ` (${activeCount})` : ""}</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" aria-label="Filter products"
              className="flex max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-2rem)] flex-col rounded-panel p-0">
              <h3 className="shrink-0 border-b border-hairline px-4 py-3 text-detail font-semibold">Filter products</h3>
              {draft && <>
                <div className="grid min-h-0 gap-3 overflow-y-auto overscroll-contain p-4">{filterControls(draft, setDraft, "catalogue-dropdown")}</div>
                <div className="flex shrink-0 gap-2 border-t border-hairline p-3">
                  <Button size="sm" variant="outline" onClick={() => setDraft(emptyFilters)}>Reset</Button>
                  <Button size="sm" className="flex-1" onClick={() => { updateUrl({ ...draft, page: "" }); setDraft(null); }}>Show {draftCount} {draftCount === 1 ? "result" : "results"}</Button>
                </div>
              </>}
            </PopoverContent>
          </Popover>}
          <OptionSelect label="Sort products" className="hidden min-h-11 w-auto shrink-0 @3xl:flex" value={sort} options={sortOptions} onValueChange={changeSort} />
          <div role="group" aria-label="Product layout" className="hidden shrink-0 @3xl:flex">
            {layoutOptions.map(({ value, label, icon: Icon }) =>
              <Button key={value} size="icon" variant={layout === value ? "secondary" : "outline"} className={value === "list" ? "rounded-r-none shadow-none" : "-ml-px rounded-l-none shadow-none"} aria-label={label} aria-pressed={layout === value} onClick={() => changeLayout(value)}>
                <Icon size={16} aria-hidden="true" />
              </Button>)}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="outline" className="shrink-0 @3xl:hidden" aria-label="Sort and view options" title="Sort and view options"><Settings2 size={16} aria-hidden="true" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 border-hairline bg-surface-soft text-ink">
              <DropdownMenuLabel>Sort products</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={sort} onValueChange={changeSort}>
                {sortOptions.map(option => <DropdownMenuRadioItem key={option.value} value={option.value}>{option.label}</DropdownMenuRadioItem>)}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator className="bg-hairline" />
              <DropdownMenuLabel>Layout</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={layout} onValueChange={changeLayout}>
                {layoutOptions.map(option => <DropdownMenuRadioItem key={option.value} value={option.value}>{option.label}</DropdownMenuRadioItem>)}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="hidden shrink-0 @3xl:block">{headerAction}</div>
      </div>
    </header>
    <div ref={contentScroll} className={cn("min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain desktop:grid desktop:grid-rows-[minmax(0,1fr)] desktop:overflow-hidden",
      hasFilters ? "desktop:grid-cols-[13rem_minmax(0,1fr)_12rem] xl:grid-cols-[15rem_minmax(0,1fr)_14rem]" : "desktop:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)]",
    )}>
      <aside id="catalogue-information" aria-label="Catalogue information" className={cn(
        "min-w-0 border-b border-hairline bg-surface-soft vizora-page-gutter py-3 desktop:block desktop:min-h-0 desktop:overflow-y-auto desktop:overscroll-contain desktop:border-r desktop:border-b-0 desktop:bg-[var(--bg-page)] desktop:px-3 desktop:py-4",
        !informationOpen && "hidden",
      )}>
        <div className="grid min-w-0 gap-3 rounded-panel border border-hairline bg-surface-soft p-3">{catalogueInformation}</div>
      </aside>
      <section ref={productScroll} aria-label="Catalogue products" className="grid min-w-0 content-start vizora-page-gutter gap-3 py-4 pb-[max(1rem,var(--vizora-safe-bottom))] desktop:min-h-0 desktop:overflow-y-auto desktop:overscroll-contain">
        <div className={cn("grid min-w-0 content-start gap-4", productOpen && "hidden")}>
          <p role="status" className="text-caption font-medium text-[var(--ink-secondary)]">{results.length} {results.length === 1 ? "product" : "products"}</p>
          {visible.length ? <ul className={cn("grid gap-4", layout === "grid" && (hasFilters ? "grid-cols-2 md:touch-layout:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4" : "grid-cols-2 md:grid-cols-3 xl:grid-cols-4"))}>
            {visible.map(product => <li key={product.id} className="min-w-0">
                <Card className="h-full overflow-hidden rounded-[12px] border-hairline bg-surface-soft shadow-none transition-colors hover:border-[#d8d0ca]">
                  <button type="button" onClick={event => { previewOpener.current = event.currentTarget; setPreview({ id: product.id }); }} className={cn("group h-full w-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring", layout === "list" && "flex items-center")}>
                    <CatalogueImage image={primaryImage(product)} className={layout === "list" ? "aspect-square w-20 shrink-0 bg-[var(--bg-avatar)] sm:w-[88px]" : "aspect-[4/3]"} />
                    <span className={cn("block min-w-0 p-3", layout === "list" && "flex-1")}>
                      <span className="block truncate text-caption font-semibold text-[var(--ink-primary)] group-hover:underline" title={product.name}>{product.name}</span>
                      <span className="mt-1 block truncate text-caption text-[var(--ink-secondary)]">{[product.sku, product.brand || product.manufacturer, product.category?.name].filter(Boolean).join(" · ")}</span>
                      <span className="mt-2 flex flex-wrap gap-1.5">
                        {[...new Set([product.material_type, product.finish_color].filter(Boolean))].map(value => <Badge key={value} className="max-w-full rounded-full border-hairline bg-[var(--bg-page)] px-2 py-0.5 text-caption leading-4 text-[var(--ink-secondary)]" variant="outline"><span className="truncate">{value}</span></Badge>)}
                      </span>
                    </span>
                  </button>
                </Card>
              </li>)}
          </ul> : <EmptyState icon={<Package size={20} aria-hidden="true" />} title={item.products.length ? "No matching products" : "No products in this catalogue"}
            description={search ? `No results for “${search}”.` : item.products.length ? "Try removing a filter." : "Products will appear here when added to the catalogue."}
            action={(activeCount > 0 || search) && <Button variant="outline" onClick={() => { searchFor(""); updateUrl({ ...emptyFilters, q: "", page: "" }); }}>Clear search and filters</Button>} />}
          {pageCount > 1 && <nav aria-label="Product pages" className="flex flex-wrap items-center justify-end gap-2">
            <Button size="sm" variant="outline" disabled={page === 1} onClick={() => updateUrl({ page: String(page - 1) })}>Previous</Button>
            <span className="text-detail text-muted">{page} of {pageCount}</span>
            <Button size="sm" variant="outline" disabled={page === pageCount} onClick={() => updateUrl({ page: String(page + 1) })}>Next</Button>
          </nav>}
        </div>
        {activeProduct && <Card className="overflow-hidden">
          <header className="grid gap-2 border-b border-hairline p-4 sm:px-6">
            <Button size="sm" variant="ghost" className="-ml-3 w-fit" onClick={closeProduct}><ArrowLeft size={16} aria-hidden="true" /> Back to products</Button>
            <div>
              <h3 ref={detailHeading} tabIndex={-1} className="scroll-mt-20 break-words text-h3 font-semibold tracking-tight focus:outline-none sm:text-h2">{activeProduct.name}</h3>
              {(activeProduct.sku || activeProduct.category?.name) && <p className="mt-1 break-words text-detail text-muted">{[activeProduct.sku, activeProduct.category?.name].filter(Boolean).join(" · ")}</p>}
            </div>
          </header>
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
              <dl className="grid gap-2 text-detail">
                {facets.map(({ key, label, value }) => value(activeProduct) && <div key={key} className="flex justify-between gap-2 border-b border-hairline pb-2"><dt className="text-muted">{label}</dt><dd className="text-right font-medium">{value(activeProduct)}</dd></div>)}
              </dl>
              {activeProduct.description && <p className="whitespace-pre-line break-words text-detail text-body">{activeProduct.description}</p>}
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={activeIndex < 1} onClick={() => setPreview({ id: results[activeIndex - 1].id })}><ChevronLeft size={16} aria-hidden="true" /> Previous</Button>
                <Button size="sm" variant="outline" disabled={activeIndex < 0 || activeIndex >= results.length - 1} onClick={() => setPreview({ id: results[activeIndex + 1].id })}>Next <ChevronRight size={16} aria-hidden="true" /></Button>
              </div>
            </div>
          </div>
        </Card>}
      </section>
      {hasFilters && <aside aria-label="Product filters" className="hidden min-h-0 min-w-0 overflow-y-auto overscroll-contain border-l border-hairline bg-[var(--bg-page)] p-3 desktop:block">
        <Card className="grid gap-3 rounded-panel border-hairline bg-surface-soft p-3 shadow-none">
          <div className="flex items-center justify-between gap-2">
              <h3 className="text-detail font-semibold">Filters{activeCount > 0 && <span className="ml-1.5 tabular-nums text-muted">({activeCount})</span>}</h3>
              {activeCount > 0 && <button type="button" className="min-h-8 rounded-control px-1 focus-visible:outline-2 focus-visible:outline-focus-ring" onClick={() => updateUrl({ ...emptyFilters, page: "" })}>
                <span className="text-caption font-semibold text-accent">Clear all</span>
              </button>}
          </div>
          {filterControls(filters, values => updateUrl({ ...values, page: "" }), "catalogue-sidebar")}
        </Card>
      </aside>}
    </div>

  </section>;
}
