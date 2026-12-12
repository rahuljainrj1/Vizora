"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BookOpen,
  Check,
  Clock3,
  Copy,
  Eye,
  FileText,
  Grid2X2,
  Link2,
  List,
  Pencil,
  Plus,
  RotateCcw,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useCopyToClipboard, useToast } from "@/components/app/toast";
import { EmptyState, ErrorState } from "@/components/app/workspace-feedback";
import { Skeleton } from "@/components/ui/skeleton";
import { CatalogueBrowser, CatalogueImage } from "./catalogue-browser";
import { useWorkspaceRole } from "@/components/app/workspace-role-context";
import { Button, buttonVariants, FilterPill } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

// Same Vizora tokens, buttons, chips and cards as the Product Catalogue page.
// TODO: these are duplicated from the catalogue workspace. Move them into one shared module.

const btnAccent = buttonVariants({ variant: "warm", size: "compact" });
const btnSecondary = buttonVariants({ variant: "outline", size: "compact" });
const btnChip = buttonVariants({ variant: "chip", size: "chip" });
const fieldPill = "vizora-control min-h-(--vizora-compact-size) rounded-(--vizora-radius-chip) border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-tan)]";
const chip = "inline-flex items-center rounded-3xl px-[9px] py-0.5 text-caption font-semibold whitespace-nowrap";
const card = "vizora-panel";
const gutter = "vizora-page-gutter";
const cell = "border-b border-[var(--border-rule)] px-3.5 py-[11px] align-middle text-detail text-[var(--ink-dashboard)]";
const tone = {
  won: "bg-[var(--status-won-bg)] text-[var(--status-won-ink)]",
  neutral: "bg-[var(--status-neutral-bg)] text-[var(--status-neutral-ink)]",
} as const;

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

function EmptyCatalogues({ isOwner }: { isOwner: boolean }) {
  return <section aria-labelledby="catalogues-empty-title" className="grid place-content-center px-4 py-(--vizora-page-bottom) text-center">
    <div className="mx-auto mb-4 grid size-12 place-items-center rounded-xl border border-[var(--border-card)] bg-[var(--bg-avatar)] text-[var(--ink-secondary)]"><BookOpen aria-hidden="true" size={22} /></div>
    <h2 id="catalogues-empty-title" className="text-h3 font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">No saved catalogues yet</h2>
    <p className="mt-1.5 text-caption text-[var(--ink-secondary)]">{isOwner ? "Build a catalogue from the products in your library." : "Catalogues created by your workspace owner will appear here."}</p>
    {isOwner && <div className="mt-5 flex justify-center">
      <Link href="/catalog/create-catalog" className={btnAccent}><Plus aria-hidden="true" /> Create catalogue</Link>
    </div>}
  </section>;
}

export function CatalogLibrary() {
  const { isOwner } = useWorkspaceRole();
  const { pushToast } = useToast();
  const { copy, copiedKey } = useCopyToClipboard();
  const router = useRouter();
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
  const sortLabel = sortOptions.find(option => option.value === sortBy)?.label ?? "";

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
  const hasFeedback = !isLoading && (Boolean(selectedId) || Boolean(loadError && data));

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
        <section aria-labelledby="saved-catalogues-heading"
          className="flex vizora-workspace-height min-h-0 flex-col overflow-hidden bg-[var(--bg-page)] text-reading text-[var(--ink-dashboard)]">
          <header className={cn("vizora-page-heading shrink-0 py-(--vizora-page-top)", gutter)}>
            <div>
              <h2 id="saved-catalogues-heading" className="text-h3 leading-[1.25] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">Saved catalogues</h2>
              <p className="mt-0.5 text-caption text-[var(--ink-secondary)]">Curated product selections ready to share with customers.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/catalogue?tab=documents" className={btnSecondary}><FileText aria-hidden="true" /> PDF imports</Link>
              {isOwner && <Link href="/catalog/create-catalog" className={btnAccent}><Plus aria-hidden="true" /> Create catalogue</Link>}
            </div>
          </header>

          {hasFeedback && <div className={cn("grid shrink-0 gap-2 pb-3", gutter)}>
            {selectedId && <p role="status" className={cn(card, "px-3.5 py-2.5 text-caption")}>This saved catalogue is unavailable.</p>}
            {loadError && data && <p role="status" className={cn(card, "flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-caption")}>
              Showing the last loaded catalogues.
              <button type="button" className={btnChip} onClick={() => void refetch()}>Retry</button>
            </p>}
          </div>}

          <div className="min-h-0 flex-1 overflow-y-auto">
            {loadError && !data && !isLoading ? (
              <div className={cn("py-4", gutter)}>
                <ErrorState title="Couldn’t load catalogues" description={loadError.message} onRetry={() => void refetch()} />
              </div>
            ) : showEmpty ? <EmptyCatalogues isOwner={isOwner} /> : (
              <div className="@container min-w-0 vizora-page-gutter pb-9">
                <section aria-label="Saved catalogue results" className="overflow-hidden vizora-panel">
                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-rule)] px-4 py-2.5">
                    <div role="group" aria-label="Catalogue filter" className="flex flex-wrap items-center gap-1.5">
                      {statusOptions.map(option => <FilterPill key={option.value} active={statusFilter === option.value}
                        onClick={() => setStatusFilter(option.value)}>{option.label}</FilterPill>)}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input type="text" aria-label="Search saved catalogues" maxLength={120} value={query} placeholder="Search catalogues..."
                        onChange={event => setQuery(event.target.value)} className={cn(fieldPill, "min-w-0 w-full sm:w-[190px]")} />
                      <OptionSelect label="Sort saved catalogues" className="sm:w-44" value={sortBy} onValueChange={setSortBy} options={sortOptions} />
                      <div role="group" aria-label="Catalogue view" className="flex shrink-0 gap-0.5">
                        {([["list", "List view", List], ["grid", "Grid view", Grid2X2]] as const).map(([value, label, Icon]) =>
                          <button key={value} type="button" aria-label={label} aria-pressed={layout === value} onClick={() => setLayout(value)}
                            className={cn("inline-flex size-[30px] items-center justify-center rounded-lg transition-colors duration-150 motion-reduce:transition-none hover:bg-[var(--bg-chip)] hover:text-[var(--ink-primary)]",
                              layout === value ? "bg-[var(--bg-chip)] text-[var(--ink-primary)]" : "text-[var(--ink-secondary)]")}>
                            <Icon size={16} aria-hidden="true" />
                          </button>)}
                      </div>
                    </div>
                  </div>
                  <p className="sr-only" aria-live="polite">{filteredItems.length} {filteredItems.length === 1 ? "catalogue" : "catalogues"}</p>

                  {isLoading ? <div role="status" className={cn("grid gap-3 p-4", layout === "grid" && "grid-cols-2")}>
                    <span className="sr-only">Loading saved catalogues</span>
                    {[0, 1, 2, 3].map(index => <Skeleton key={index} className={cn("bg-[var(--bg-chip)] motion-reduce:animate-none", layout === "grid" ? "aspect-square" : "h-[60px]")} />)}
                  </div> : filteredItems.length ? (
                    layout === "grid"
                      ? <CatalogueGrid items={filteredItems} />
                      : <CatalogueTable items={filteredItems} open={href => router.push(href)} />
                  ) : <div className="p-4">
                    <EmptyState compact title="No matching catalogues">
                      <p>{query.trim() ? `No results for “${query.trim()}”.` : "Try a different filter."}</p>
                      {hasActiveFilters && <button type="button" className={cn(btnSecondary, "mt-4")} onClick={clearFilters}>Clear filters</button>}
                    </EmptyState>
                  </div>}

                  {!isLoading && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-rule)] px-4 py-2.5 text-caption text-[var(--ink-muted)]">
                    <span>Showing {filteredItems.length} of {catalogItems.length} catalogues</span>
                    <span>Sorted by {sortLabel.toLowerCase()}</span>
                  </div>}
                </section>
              </div>
            )}
          </div>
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
              <p className="text-caption font-semibold text-muted">Share link</p>
              <a
                href={shareUrl}
                className="mt-2 block break-all text-detail leading-6 text-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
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

function CatalogueTable({ items, open }: { items: CatalogLibraryItem[]; open: (href: string) => void }) {
  return <div className="w-full overflow-x-auto">
    <table className="w-full min-w-[640px] border-collapse text-left">
      <thead>
        <tr>{["Catalogue", "Products", "Share links", "Opens", "Updated"].map(heading =>
          <th key={heading} scope="col" className="border-b border-[var(--border-rule)] bg-[var(--bg-chip)] px-3.5 py-[9px] text-caption font-semibold whitespace-nowrap text-[var(--ink-muted)] select-none">{heading}</th>)}
        </tr>
      </thead>
      <tbody>{items.map(item => {
        const href = `/catalogue?catalog=${item.catalog.id}`;
        return <tr key={item.catalog.id}
          onClick={event => { if (!(event.target as HTMLElement).closest("button,a")) open(href); }}
          className="cursor-pointer transition-colors duration-[120ms] motion-reduce:transition-none hover:bg-[var(--bg-row-selected)] [&:last-child>td]:border-b-0 [&:last-child>th]:border-b-0">
          <th scope="row" className={cn(cell, "font-normal")}>
            <div className="flex min-w-0 items-center gap-2.5">
              <CatalogueImage image={item.thumbnails[0]} className="size-[38px] shrink-0 overflow-hidden rounded-lg border border-[var(--border-card)]" />
              <div className="min-w-0">
                <Link href={href} title={item.coverTitle}
                  className="block text-left font-semibold break-words text-[var(--ink-primary)] hover:underline focus-visible:outline-2 focus-visible:outline-focus-ring">{item.coverTitle}</Link>
                <span className="block text-caption text-[var(--ink-muted)]">{item.catalog.title !== item.coverTitle ? item.catalog.title : "Saved catalogue"}</span>
              </div>
            </div>
          </th>
          <td className={cn(cell, "tabular-nums")}>{item.products.length}</td>
          <td className={cn(cell, "tabular-nums")}>
            {item.stats.links > 0 ? <span className={cn(chip, tone.neutral)}>{item.stats.links} {item.stats.links === 1 ? "link" : "links"}</span> : <span className="text-[var(--ink-muted)]">—</span>}
          </td>
          <td className={cn(cell, "tabular-nums")}>{item.stats.opens}</td>
          <td className={cn(cell, "whitespace-nowrap text-[var(--ink-secondary)]")}>{formatDate(item.catalog.updated_at)}</td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

function CatalogueGrid({ items }: { items: CatalogLibraryItem[] }) {
  return <ul className="grid grid-cols-1 gap-(--vizora-grid-gap) p-4 @md:grid-cols-2 @3xl:grid-cols-3">
    {items.map(item => <li key={item.catalog.id} className="min-w-0">
      <Link href={`/catalogue?catalog=${item.catalog.id}`}
        className="group flex h-full w-full flex-col overflow-hidden vizora-panel text-left transition-colors hover:border-[var(--border-input)] focus-visible:outline-2 focus-visible:outline-focus-ring motion-reduce:transition-none">
        <CatalogueImage image={item.thumbnails[0]} className="aspect-[4/3]" />
        <span className="grid flex-1 content-start gap-1 p-3 @lg:p-4">
          <span className="line-clamp-2 break-words text-caption font-semibold leading-snug text-[var(--ink-primary)] group-hover:underline @lg:text-detail" title={item.coverTitle}>{item.coverTitle}</span>
          <span className="block truncate text-caption text-[var(--ink-secondary)]">{item.products.length} {item.products.length === 1 ? "product" : "products"} · Updated {formatDate(item.catalog.updated_at)}</span>
          {item.stats.links > 0 && <span className={cn(chip, tone.neutral, "mt-1 w-fit")}>{item.stats.links} {item.stats.links === 1 ? "share link" : "share links"}</span>}
        </span>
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
        <span className="text-caption font-medium">{label}</span>
      </div>
      <p className="mt-1 text-h4 font-semibold text-ink [overflow-wrap:anywhere]">{value}</p>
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