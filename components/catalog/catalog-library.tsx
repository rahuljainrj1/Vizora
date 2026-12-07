"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  BookOpen,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  Eye,
  FileText,
  Grid2X2,
  Link2,
  List,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useCopyToClipboard, useToast } from "@/components/app/toast";
import {
  EmptyState,
  ErrorState,
} from "@/components/app/workspace-feedback";
import { WorkspaceSplitView } from "@/components/app/workspace-split-view";
import { Skeleton } from "@/components/ui/skeleton";
import { CatalogueBrowser, CatalogueImage } from "./catalogue-browser";
import { useWorkspaceRole } from "@/components/app/workspace-role-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/option-select";
import { apiFetch } from "@/lib/client-api";
import { useBootstrapQuery, useInvalidateWorkspaceQueries } from "@/lib/queries";
import { cn, formatSeconds } from "@/lib/utils";
import type {
  Catalog,
  CatalogSession,
  ProductWithImages,
} from "@/lib/types";

const PdfDownloadButton = dynamic(
  () => import("./pdf-download-button").then((module) => module.PdfDownloadButton),
  { ssr: false },
);

const statusOptions = [
  { value: "all", label: "All catalogues" },
  { value: "with-links", label: "With links" },
  { value: "no-links", label: "No links" },
  { value: "opened", label: "Opened" },
  { value: "not-opened", label: "Not opened" },
];

const sortOptions = [
  { value: "updated", label: "Recently updated" },
  { value: "title", label: "Title A–Z" },
  { value: "opens", label: "Most opens" },
  { value: "links", label: "Most links" },
  { value: "items", label: "Most items" },
];

export type CatalogLibraryItem = {
  catalog: Catalog;
  products: ProductWithImages[];
  stats: ReturnType<typeof getSessionTotals>;
  coverTitle: string;
  description: string;
  layoutByProduct: Record<string, "hero" | "image" | "compact" | "detail">;
  thumbnails: ProductWithImages["images"];
};

export function CatalogLibrary() {
  const { isOwner } = useWorkspaceRole();
  const { pushToast } = useToast();
  const { copy, copiedKey } = useCopyToClipboard();
  const {
    data = null,
    error: loadError,
    isLoading,
    refetch,
  } = useBootstrapQuery();
  const invalidateWorkspaceQueries = useInvalidateWorkspaceQueries();
  const [busyCatalogId, setBusyCatalogId] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState("");
  const [shareTitle, setShareTitle] = useState("");
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("updated");
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const selectedId = useSearchParams().get("catalog");

  const productById = useMemo(
    () => new Map(data?.products.map((product) => [product.id, product]) ?? []),
    [data?.products],
  );

  const catalogItems = useMemo<CatalogLibraryItem[]>(() => {
    const sessions = data?.sessions ?? [];

    return (data?.catalogs ?? []).map((catalog) => {
      const products = getCatalogProducts(catalog, productById);
      return {
        catalog,
        products,
        stats: getSessionTotals(catalog.id, sessions),
        coverTitle: getCatalogDisplayTitle(catalog),
        description: getCatalogDescription(catalog),
        layoutByProduct: getCatalogLayoutMap(catalog),
        thumbnails: products.flatMap((product) => product.images).slice(0, 3),
      };
    });
  }, [data?.catalogs, data?.sessions, productById]);

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return catalogItems
      .filter((item) => {
        const queryText = [
          item.coverTitle,
          item.catalog.title,
          item.description,
          item.products.map((product) => product.sku).join(" "),
        ]
          .join(" ")
          .toLowerCase();
        const matchesQuery = normalizedQuery
          ? queryText.includes(normalizedQuery)
          : true;
        const matchesFilter =
          statusFilter === "all" ||
          (statusFilter === "with-links" && item.stats.links > 0) ||
          (statusFilter === "no-links" && item.stats.links === 0) ||
          (statusFilter === "opened" && item.stats.opens > 0) ||
          (statusFilter === "not-opened" && item.stats.opens === 0);

        return matchesQuery && matchesFilter;
      })
      .sort((first, second) => {
        if (sortBy === "title") {
          return first.coverTitle.localeCompare(second.coverTitle);
        }
        if (sortBy === "opens") {
          return second.stats.opens - first.stats.opens;
        }
        if (sortBy === "links") {
          return second.stats.links - first.stats.links;
        }
        if (sortBy === "items") {
          return second.products.length - first.products.length;
        }
        return (
          new Date(second.catalog.updated_at).getTime() -
          new Date(first.catalog.updated_at).getTime()
        );
      });
  }, [catalogItems, query, sortBy, statusFilter]);

  const selectedItem = catalogItems.find(item => item.catalog.id === selectedId);
  const hasActiveFilters = Boolean(query.trim()) || statusFilter !== "all" || sortBy !== "updated";

  function clearFilters() {
    setQuery("");
    setStatusFilter("all");
    setSortBy("updated");
  }

  async function createShareLink(catalog: Catalog) {
    setBusyCatalogId(catalog.id);
    try {
      const result = await apiFetch<{ session: CatalogSession; url: string }>(
        "/api/catalog-sessions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ catalogId: catalog.id }),
        },
      );
      setShareTitle(getCatalogDisplayTitle(catalog));
      setShareUrl(result.url);
      setShareDialogOpen(true);
      pushToast({
        tone: "success",
        title: "Share link created",
        description: "The customer-ready link is ready to copy.",
      });
      await invalidateWorkspaceQueries();
    } catch (shareError) {
      pushToast({
        tone: "error",
        title: "Couldn’t create share link",
        description:
          shareError instanceof Error ? shareError.message : "Please try again.",
      });
    } finally {
      setBusyCatalogId(null);
    }
  }

  const showEmpty = !isLoading && !catalogItems.length;
  const createAction = isOwner && (
    <Button asChild size="sm"><Link href="/catalog/create-catalog" aria-label="Create catalogue"><Plus size={16} aria-hidden="true" /> <span className="sm:hidden">Create</span><span className="hidden sm:inline">Create catalogue</span></Link></Button>
  );

  return (
    <>
      {selectedItem ? (
        <CatalogueBrowser key={selectedItem.catalog.id} item={selectedItem}
          headerAction={selectedItem.products.length > 0 && (
            <Button size="sm" asChild><Link href={`/sessions/create?catalog=${selectedItem.catalog.id}`} aria-label="Create customer session">
              <Plus size={16} aria-hidden="true" />
              <span className="sm:hidden">New session</span>
              <span className="hidden sm:inline">Create customer session</span>
            </Link></Button>
          )}
          actions={<>
            {isOwner && <Button size="sm" variant="outline" asChild><Link href={`/catalog/create-catalog?id=${selectedItem.catalog.id}`}>
              <Pencil size={16} aria-hidden="true" /> Edit catalogue
            </Link></Button>}
            {data?.vendor && <PdfDownloadButton vendor={data.vendor} categories={data.categories} products={selectedItem.products}
              title={selectedItem.catalog.title} coverTitle={selectedItem.coverTitle} description={selectedItem.description}
              layoutByProduct={selectedItem.layoutByProduct} variant="outline" />}
            {isOwner && <Button size="sm" variant="outline" loading={busyCatalogId === selectedItem.catalog.id} disabled={!selectedItem.products.length} onClick={() => void createShareLink(selectedItem.catalog)}>
              <Link2 size={16} aria-hidden="true" /> Share view-only link
            </Button>}
          </>}
          engagement={<>
            <Metric icon={<Eye />} label="Opens" value={String(selectedItem.stats.opens)} />
            <Metric icon={<RotateCcw />} label="Revisits" value={String(selectedItem.stats.revisits)} />
            <Metric icon={<Clock3 />} label="Time spent" value={formatSeconds(selectedItem.stats.time)} />
            <Metric icon={<Link2 />} label="Share links" value={String(selectedItem.stats.links)} />
          </>}
        />
      ) : (
        <section aria-labelledby="saved-catalogues-heading" className="flex h-[calc(100dvh-3.75rem)] min-h-0 flex-col overflow-hidden bg-canvas">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-hairline bg-canvas px-4 py-4 sm:px-6 md:py-5">
            <div>
              <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">Sales & catalogue</p>
              <h2 id="saved-catalogues-heading" className="text-xl font-semibold tracking-tight sm:text-[26px]">Saved catalogues</h2>
            </div>
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <Button asChild size="sm" variant="ghost" className="max-sm:w-11 max-sm:px-0"><Link href="/catalogue?tab=documents" aria-label="PDF imports"><FileText size={16} aria-hidden="true" /> <span className="hidden sm:inline">PDF imports</span></Link></Button>
              {createAction}
            </div>
          </header>
          <WorkspaceSplitView
            className={cn("h-auto flex-1", !showEmpty && "md:grid-cols-[minmax(0,3fr)_minmax(17rem,2fr)] lg:grid-cols-[minmax(0,3fr)_minmax(19rem,2fr)]")}
            listLabel="Saved catalogue results"
            detailLabel="Catalogue overview"
            hideDetailOnMobile
            listHidden={showEmpty}
            detail={showEmpty ? (
              <div className="mx-auto grid max-w-2xl gap-3">
                {selectedId && <p role="status" className="text-sm text-muted">This saved catalogue is unavailable.</p>}
                {loadError && !data ? (
                  <ErrorState title="Couldn’t load catalogues" description={loadError.message} onRetry={() => void refetch()} />
                ) : (
                  <EmptyState icon={<BookOpen size={20} aria-hidden="true" />}
                    title="No saved catalogues yet"
                    description={isOwner ? "Build a catalogue from the products in your library." : "Catalogues created by your workspace owner will appear here."}
                    action={createAction} />
                )}
              </div>
            ) : isLoading ? (
              <Skeleton className="h-40 rounded-panel bg-surface-card motion-reduce:animate-none" />
            ) : <CatalogueOverview items={catalogItems} />}
            list={<div className="@container min-w-0">
              <div className="sticky top-0 z-10 grid gap-2 border-b border-hairline bg-surface-soft px-4 py-3 sm:px-6">
                <div className="flex items-center gap-2">
                  <label className="relative min-w-0 flex-1">
                    <span className="sr-only">Search saved catalogues</span>
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                    <Input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search catalogues…" className="pl-9 shadow-none" />
                  </label>
                  <div role="group" aria-label="Catalogue view" className="flex shrink-0">
                    <Button size="icon" variant={layout === "list" ? "secondary" : "outline"} aria-label="List view" aria-pressed={layout === "list"} className="rounded-r-none shadow-none" onClick={() => setLayout("list")}><List size={17} aria-hidden="true" /></Button>
                    <Button size="icon" variant={layout === "grid" ? "secondary" : "outline"} aria-label="Grid view" aria-pressed={layout === "grid"} className="-ml-px rounded-l-none shadow-none" onClick={() => setLayout("grid")}><Grid2X2 size={17} aria-hidden="true" /></Button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 @lg:flex">
                  <OptionSelect label="Filter saved catalogues" className="min-h-11 @lg:w-auto @lg:min-w-36" value={statusFilter} onValueChange={setStatusFilter} options={statusOptions} />
                  <OptionSelect label="Sort saved catalogues" className="min-h-11 @lg:w-auto @lg:min-w-40" value={sortBy} onValueChange={setSortBy} options={sortOptions} />
                </div>
              </div>
              <div className="grid gap-3 px-4 py-4 sm:px-6">
                {!isLoading && selectedId && <p role="status" className="text-sm text-muted">This saved catalogue is unavailable.</p>}
                {loadError && <p role="status" className="rounded-control border border-hairline bg-surface-card p-3 text-sm">Showing the last loaded catalogues. <button className="underline" onClick={() => void refetch()}>Retry</button></p>}
                {isLoading ? (
                  <div role="status" className="grid gap-3">
                    <span className="sr-only">Loading saved catalogues</span>
                    {[0, 1, 2, 3].map(index => <Skeleton key={index} className="h-20 rounded-control bg-surface-card motion-reduce:animate-none" />)}
                  </div>
                ) : <>
                  <p className="text-xs font-medium text-muted" aria-live="polite">{filteredItems.length} {filteredItems.length === 1 ? "catalogue" : "catalogues"}</p>
                  {filteredItems.length ? <CatalogueResults items={filteredItems} layout={layout} /> : (
                    <EmptyState icon={<Search size={20} aria-hidden="true" />}
                      title="No matching catalogues"
                      description={query.trim() ? `No results for “${query.trim()}”.` : "Try a different filter."}
                      action={hasActiveFilters ? <Button variant="outline" onClick={clearFilters}>Clear filters</Button> : undefined} />
                  )}
                </>}
              </div>
            </div>}
          />
        </section>
      )}
      <Dialog open={shareDialogOpen} onOpenChange={setShareDialogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{shareTitle || "Link ready"}</DialogTitle>
            <DialogDescription>
              Anyone with the link can view this catalogue.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-5 px-5 pb-6 sm:px-7 sm:pb-7">
            <div className="rounded-control border border-hairline bg-surface-card p-4">
              <p className="text-xs font-semibold text-muted">Share link</p>
              <a
                href={shareUrl}
                className="mt-2 block break-all text-sm leading-6 text-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                target="_blank"
                rel="noreferrer"
              >
                {shareUrl}
              </a>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button
                className="flex-1"
                onClick={() =>
                  void copy(shareUrl, shareUrl, "Share link copied")
                }
              >
                {copiedKey === shareUrl ? (
                  <Check className="size-4" aria-hidden="true" />
                ) : (
                  <Copy className="size-4" aria-hidden="true" />
                )}
                {copiedKey === shareUrl ? "Copied" : "Copy link"}
              </Button>
              <Button variant="outline" className="flex-1" asChild>
                <a href={`https://wa.me/?text=${encodeURIComponent(shareUrl)}`} target="_blank" rel="noreferrer">
                  Share on WhatsApp
                </a>
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function CatalogueOverview({ items }: { items: CatalogLibraryItem[] }) {
  const products = new Set(items.flatMap(item => item.products.map(product => product.id)));
  const links = items.reduce((total, item) => total + item.stats.links, 0);
  const opens = items.reduce((total, item) => total + item.stats.opens, 0);

  return <div className="grid gap-4">
    <h3 className="text-lg font-semibold tracking-tight">Catalogue overview</h3>
    <div className="grid grid-cols-2 gap-2">
      <Metric icon={<BookOpen />} label="Saved catalogues" value={items.length.toLocaleString()} />
      <Metric icon={<Package />} label="Unique products" value={products.size.toLocaleString()} />
      <Metric icon={<Link2 />} label="Share links" value={links.toLocaleString()} />
      <Metric icon={<Eye />} label="Opens" value={opens.toLocaleString()} />
    </div>
  </div>;
}

function CatalogueResults({ items, layout }: { items: CatalogLibraryItem[]; layout: "list" | "grid" }) {
  const grid = layout === "grid";
  return <ul className={grid
    ? "grid grid-cols-2 gap-3 @lg:gap-4 @3xl:grid-cols-3"
    : "divide-y divide-hairline overflow-hidden rounded-panel border border-hairline bg-surface-soft"}>
    {items.map(item => <li key={item.catalog.id} className="min-w-0">
      <Link href={`/catalogue?catalog=${item.catalog.id}`} className={cn(
        "group flex h-full min-w-0 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring motion-reduce:transition-none",
        grid ? "flex-col overflow-hidden rounded-panel border border-hairline bg-surface-soft hover:border-hairline-strong" : "items-center gap-3 px-3 py-2.5 hover:bg-surface-card",
      )}>
        <CatalogueImage image={item.thumbnails[0]} className={grid ? "aspect-[4/3]" : "size-12 shrink-0 rounded-control"} />
        <div className={cn("grid min-w-0 flex-1 content-start gap-1", grid && "p-3 @lg:p-4")}>
          <h3 className="line-clamp-2 break-words text-sm font-semibold leading-snug text-ink group-hover:underline" title={item.coverTitle}>{item.coverTitle}</h3>
          <p className="text-xs leading-relaxed text-muted">{item.products.length} {item.products.length === 1 ? "product" : "products"} · Updated {formatDate(item.catalog.updated_at)}</p>
          {item.stats.links > 0 && <Badge className="mt-1 w-fit" variant="outline">{item.stats.links} {item.stats.links === 1 ? "share link" : "share links"}</Badge>}
        </div>
        {!grid && <ChevronRight size={16} className="shrink-0 text-muted" aria-hidden="true" />}
      </Link>
    </li>)}
  </ul>;
}

function Metric({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0 rounded-control border border-hairline bg-surface-soft p-2">
      <div className="flex min-w-0 items-start gap-1.5 text-muted [&>svg]:size-4 [&>svg]:shrink-0">
        {icon}
        <span className="text-xs font-medium">{label}</span>
      </div>
      <p className="mt-1 text-lg font-semibold text-ink [overflow-wrap:anywhere]">{value}</p>
    </div>
  );
}

function getCatalogProducts(
  catalog: Catalog,
  productById: Map<string, ProductWithImages>,
) {
  return getCatalogProductIds(catalog)
    .map((productId) => productById.get(productId))
    .filter((product): product is ProductWithImages => Boolean(product));
}

function getCatalogProductIds(catalog: Catalog) {
  return Array.isArray(catalog.product_order)
    ? catalog.product_order.filter((value): value is string => typeof value === "string")
    : [];
}

function getCatalogDisplayTitle(catalog: Catalog) {
  if (catalog.cover_title?.trim() && catalog.cover_title.trim() !== "Showroom Selection") {
    return catalog.cover_title;
  }
  if (catalog.title?.trim() && catalog.title.trim() !== "Showroom Selection") {
    return catalog.title;
  }
  return "Materials for Review";
}

function getCatalogDescription(catalog: Catalog) {
  const options = catalog.options;
  if (options && typeof options === "object" && !Array.isArray(options)) {
    const descriptionValue = (options as Record<string, unknown>).description;
    if (typeof descriptionValue === "string" && descriptionValue.trim()) {
      return descriptionValue;
    }
  }
  return "Curated finishes, material options, and fabrication details prepared for client review.";
}

function getCatalogLayoutMap(
  catalog: Catalog,
): Record<string, "hero" | "image" | "compact" | "detail"> {
  const options = catalog.options;
  if (options && typeof options === "object" && !Array.isArray(options)) {
    const value = (options as Record<string, unknown>).layoutByProduct;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return Object.fromEntries(
        Object.entries(value).filter(
          (
            entry,
          ): entry is [string, "hero" | "image" | "compact" | "detail"] =>
            typeof entry[1] === "string" &&
            ["hero", "image", "compact", "detail"].includes(entry[1]),
        ),
      );
    }
  }
  return {};
}

function getSessionTotals(catalogId: string, sessions: CatalogSession[]) {
  const matchingSessions = sessions.filter(
    (session) => session.catalog_id === catalogId,
  );

  return {
    links: matchingSessions.length,
    opens: matchingSessions.reduce((sum, session) => sum + session.open_count, 0),
    revisits: matchingSessions.reduce(
      (sum, session) => sum + session.revisit_count,
      0,
    ),
    time: matchingSessions.reduce(
      (sum, session) => sum + session.total_time_seconds,
      0,
    ),
  };
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}
