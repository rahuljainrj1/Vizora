"use client";

/* eslint-disable @next/next/no-img-element */

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  BookOpen,
  Check,
  Clock3,
  Copy,
  ExternalLink,
  Eye,
  Link2,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useCopyToClipboard, useToast } from "@/components/app/toast";
import {
  EmptyState,
  ErrorState,
  WorkspaceLoading,
} from "@/components/app/workspace-feedback";
import { WorkspaceSplitView } from "@/components/app/workspace-split-view";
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
import { Select } from "@/components/ui/select";
import { apiFetch } from "@/lib/client-api";
import { useBootstrapQuery, useInvalidateWorkspaceQueries } from "@/lib/queries";
import { cn, formatSeconds } from "@/lib/utils";
import type {
  BootstrapData,
  Catalog,
  CatalogSession,
  ProductWithImages,
} from "@/lib/types";

const PdfDownloadButton = dynamic(
  () => import("./pdf-download-button").then((module) => module.PdfDownloadButton),
  { ssr: false },
);

const statusOptions = [
  { value: "all", label: "All catalogs" },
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

type CatalogLibraryItem = {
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
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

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

  const selectedItem =
    filteredItems.find((item) => item.catalog.id === selectedId) ??
    filteredItems[0] ??
    null;
  const hasActiveFilters =
    Boolean(query.trim()) || statusFilter !== "all" || sortBy !== "updated";

  function clearFilters() {
    setQuery("");
    setStatusFilter("all");
    setSortBy("updated");
  }

  function selectCatalog(catalogId: string) {
    setSelectedId(catalogId);
    setMobileDetailOpen(true);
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

  if (isLoading) return <WorkspaceLoading />;

  if (loadError && !data) {
    return (
      <ErrorState
        title="Couldn’t load catalogs"
        description={
          loadError instanceof Error ? loadError.message : "Please try again."
        }
        onRetry={() => void refetch()}
      />
    );
  }

  const emptyDetail = (
    <EmptyState
      icon={<BookOpen className="size-5" aria-hidden="true" />}
      title={filteredItems.length ? "Select a catalog" : "No catalogs in this view"}
      description={
        filteredItems.length
          ? "Choose a catalog to review its products, engagement, and sharing actions."
          : hasActiveFilters
            ? "Try a different search or filter to find a saved catalog."
            : isOwner
              ? "Create a curated product selection to share with your customers."
              : "Catalogs created by the workspace owner will appear here."
      }
      action={
        hasActiveFilters ? (
          <Button variant="outline" onClick={clearFilters}>
            Clear filters
          </Button>
        ) : isOwner ? (
          <Button asChild>
            <Link href="/catalog/create-catalog">
              <Plus className="size-4" aria-hidden="true" />
              Create catalog
            </Link>
          </Button>
        ) : undefined
      }
    />
  );

  return (
    <div className="grid gap-4">
      <WorkspaceSplitView
        listLabel="Catalog list"
        detailLabel={selectedItem?.coverTitle ?? "Catalog details"}
        mobileDetailOpen={mobileDetailOpen}
        onBack={() => setMobileDetailOpen(false)}
        emptyDetail={emptyDetail}
        list={
          <div className="min-h-full">
            <div className="sticky top-0 z-10 space-y-3 border-b border-hairline bg-surface-soft/95 p-4 backdrop-blur-md">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-ink">
                    {filteredItems.length}{" "}
                    {filteredItems.length === 1 ? "catalog" : "catalogs"}
                  </p>
                  {!isOwner ? <Badge variant="outline">Read-only</Badge> : null}
                </div>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-xs font-semibold text-body hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    Clear
                  </button>
                ) : null}
              </div>

              <label className="relative block">
                <span className="sr-only">Search catalogs</span>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search title, description, or SKU"
                  className="pl-10"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="min-w-0">
                  <span className="sr-only">Filter catalogs</span>
                  <Select
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    className="px-2 text-xs"
                  >
                    {statusOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </label>
                <label className="min-w-0">
                  <span className="sr-only">Sort catalogs</span>
                  <Select
                    value={sortBy}
                    onChange={(event) => setSortBy(event.target.value)}
                    className="px-2 text-xs"
                  >
                    {sortOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </label>
              </div>
            </div>

            {filteredItems.length ? (
              <div className="divide-y divide-hairline" role="list">
                {filteredItems.map((item) => (
                  <CatalogRow
                    key={item.catalog.id}
                    item={item}
                    selected={item.catalog.id === selectedItem?.catalog.id}
                    onSelect={() => selectCatalog(item.catalog.id)}
                  />
                ))}
              </div>
            ) : (
              <div className="p-4">
                <EmptyState
                  icon={<Search className="size-5" aria-hidden="true" />}
                  title={catalogItems.length ? "No matching catalogs" : "No catalogs yet"}
                  description={
                    catalogItems.length
                      ? "Clear the current filters to return to the full library."
                      : isOwner
                        ? "Build your first catalog from the product library."
                        : "Saved catalogs will appear here when they are available."
                  }
                  action={
                    catalogItems.length ? (
                      <Button variant="outline" onClick={clearFilters}>
                        Clear filters
                      </Button>
                    ) : isOwner ? (
                      <Button asChild>
                        <Link href="/catalog/create-catalog">
                          <Plus className="size-4" aria-hidden="true" />
                          Create catalog
                        </Link>
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            )}
          </div>
        }
        detail={
          selectedItem ? (
            <CatalogDetail
              item={selectedItem}
              data={data}
              isOwner={isOwner}
              busy={busyCatalogId === selectedItem.catalog.id}
              onCreateShareLink={() => void createShareLink(selectedItem.catalog)}
              copiedKey={copiedKey}
              onCopy={(text, key, title) => copy(text, key, title)}
            />
          ) : null
        }
      />

      {isOwner ? (
        <Dialog open={shareDialogOpen} onOpenChange={setShareDialogOpen}>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>{shareTitle || "Catalog link ready"}</DialogTitle>
              <DialogDescription>
                Copy this customer-ready link for WhatsApp, or open it to review the
                read-only catalog experience.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-5 px-5 pb-6 sm:px-7 sm:pb-7">
              <div className="rounded-control border border-hairline bg-surface-card p-4">
                <p className="text-xs font-semibold text-muted">Catalog URL</p>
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
                    void copy(shareUrl, "catalog-share-link", "Share link copied")
                  }
                >
                  {copiedKey === "catalog-share-link" ? (
                    <Check className="size-4" aria-hidden="true" />
                  ) : (
                    <Copy className="size-4" aria-hidden="true" />
                  )}
                  {copiedKey === "catalog-share-link" ? "Copied" : "Copy link"}
                </Button>
                <Button variant="outline" className="flex-1" asChild>
                  <a href={shareUrl} target="_blank" rel="noreferrer">
                    <ExternalLink className="size-4" aria-hidden="true" />
                    Open catalog
                  </a>
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

function CatalogRow({
  item,
  selected,
  onSelect,
}: {
  item: CatalogLibraryItem;
  selected: boolean;
  onSelect: () => void;
}) {
  const image = item.thumbnails[0];

  return (
    <button
      type="button"
      role="listitem"
      aria-current={selected ? "true" : undefined}
      onClick={onSelect}
      className={cn(
        "grid w-full grid-cols-[64px_minmax(0,1fr)] items-center gap-3 p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring",
        selected ? "bg-accent-soft/60" : "hover:bg-surface-card",
      )}
    >
      {image ? (
        <img
          src={image.public_url}
          alt=""
          className="size-16 rounded-control border border-hairline bg-surface-card object-cover"
        />
      ) : (
        <span className="grid size-16 place-items-center rounded-control border border-hairline bg-surface-card text-muted">
          <BookOpen className="size-5" aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">{item.products.length} items</Badge>
          {item.stats.links ? (
            <Badge variant="accent">{item.stats.links} links</Badge>
          ) : null}
        </span>
        <span className="mt-2 block truncate text-sm font-semibold text-ink">
          {item.coverTitle}
        </span>
        <span className="mt-1 block truncate text-xs leading-5 text-muted">
          Updated {formatDate(item.catalog.updated_at)}
        </span>
      </span>
    </button>
  );
}

function CatalogDetail({
  item,
  data,
  isOwner,
  busy,
  onCreateShareLink,
  copiedKey,
  onCopy,
}: {
  item: CatalogLibraryItem;
  data: BootstrapData | null;
  isOwner: boolean;
  busy: boolean;
  onCreateShareLink: () => void;
  copiedKey: string | null;
  onCopy: (text: string, key: string, title: string) => Promise<boolean>;
}) {
  return (
    <article className="grid gap-6">
      <CatalogCover item={item} />

      <header className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{item.products.length} products</Badge>
          <Badge variant={item.stats.links ? "accent" : "outline"}>
            {item.stats.links} {item.stats.links === 1 ? "link" : "links"}
          </Badge>
          {!isOwner ? <Badge variant="outline">Read-only</Badge> : null}
        </div>
        <div>
          <h2 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
            {item.coverTitle}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-body">
            {item.description}
          </p>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
          <span>Created {formatDate(item.catalog.created_at)}</span>
          <span>Updated {formatDate(item.catalog.updated_at)}</span>
          <span>
            {item.stats.lastOpened
              ? `Last opened ${formatDate(item.stats.lastOpened)}`
              : "Not opened yet"}
          </span>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {isOwner ? (
            <Button variant="outline" asChild>
              <Link href={`/catalog/create-catalog?id=${item.catalog.id}`}>
                <Pencil className="size-4" aria-hidden="true" />
                Edit catalog
              </Link>
            </Button>
          ) : null}
          {data?.vendor ? (
            <PdfDownloadButton
              vendor={data.vendor}
              categories={data.categories}
              products={item.products}
              title={item.catalog.title}
              coverTitle={item.coverTitle}
              description={item.description}
              layoutByProduct={item.layoutByProduct}
              variant="outline"
              className="flex-1 sm:flex-none"
            />
          ) : null}
          {isOwner ? (
            <Button
              loading={busy}
              disabled={!item.products.length}
              onClick={onCreateShareLink}
            >
              <Link2 className="size-4" aria-hidden="true" />
              {busy ? "Creating link…" : "Create share link"}
            </Button>
          ) : null}
        </div>
      </header>

      <section aria-labelledby="catalog-engagement-heading" className="grid gap-3">
        <h3
          id="catalog-engagement-heading"
          className="text-sm font-semibold text-ink"
        >
          Engagement
        </h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Metric icon={<Eye />} label="Opens" value={String(item.stats.opens)} />
          <Metric
            icon={<RotateCcw />}
            label="Revisits"
            value={String(item.stats.revisits)}
          />
          <Metric
            icon={<Clock3 />}
            label="Time spent"
            value={formatSeconds(item.stats.time)}
          />
          <Metric
            icon={<Link2 />}
            label="Share links"
            value={String(item.stats.links)}
          />
        </div>
      </section>

      <section aria-labelledby="catalog-products-heading" className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 id="catalog-products-heading" className="text-sm font-semibold text-ink">
            Included products
          </h3>
          {isOwner ? (
            <Button variant="ghost" size="sm" asChild>
              <Link href={`/catalog/create-catalog?id=${item.catalog.id}`}>
                Manage order
              </Link>
            </Button>
          ) : null}
        </div>
        {item.products.length ? (
          <div className="overflow-hidden rounded-panel border border-hairline bg-surface-soft">
            {item.products.map((product, index) => {
              const image =
                product.images.find((productImage) => productImage.is_primary) ??
                product.images[0];
              return (
                <div
                  key={product.id}
                  className="flex items-center gap-3 border-b border-hairline p-3 last:border-b-0"
                >
                  <span className="w-5 shrink-0 text-xs font-semibold text-muted">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {image ? (
                    <img
                      src={image.public_url}
                      alt=""
                      className="size-14 shrink-0 rounded-control border border-hairline bg-surface-card object-cover"
                    />
                  ) : (
                    <span className="grid size-14 shrink-0 place-items-center rounded-control border border-hairline bg-surface-card text-muted">
                      <Package className="size-5" aria-hidden="true" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">
                      {product.name}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      <span>{product.sku}</span>
                      <span>{product.category?.name ?? "Uncategorized"}</span>
                      {item.layoutByProduct[product.id] ? (
                        <span className="capitalize">
                          {item.layoutByProduct[product.id]} layout
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Copy SKU ${product.sku}`}
                    onClick={() =>
                      void onCopy(product.sku, product.id, "SKU copied")
                    }
                  >
                    {copiedKey === product.id ? (
                      <Check className="size-4" aria-hidden="true" />
                    ) : (
                      <Copy className="size-4" aria-hidden="true" />
                    )}
                  </Button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-control border border-dashed border-hairline-strong bg-surface-soft p-5 text-sm leading-6 text-muted">
            This catalog has no available products. Edit it to add products before
            downloading or sharing.
          </div>
        )}
      </section>
    </article>
  );
}

function CatalogCover({ item }: { item: CatalogLibraryItem }) {
  return (
    <div className="grid aspect-[16/9] grid-cols-3 gap-px overflow-hidden rounded-panel border border-hairline bg-hairline">
      {[0, 1, 2].map((index) => {
        const image = item.thumbnails[index];
        return image ? (
          <img
            key={image.id}
            src={image.public_url}
            alt={image.alt_text ?? item.coverTitle}
            className="h-full w-full bg-surface-card object-cover"
          />
        ) : (
          <div
            key={index}
            className="grid place-items-center bg-surface-card text-muted"
          >
            <BookOpen className="size-6" aria-hidden="true" />
          </div>
        );
      })}
    </div>
  );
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
    <div className="rounded-control border border-hairline bg-surface-soft p-3">
      <div className="flex items-center gap-2 text-muted [&>svg]:size-4">
        {icon}
        <span className="text-xs font-medium">{label}</span>
      </div>
      <p className="mt-2 text-lg font-semibold text-ink">{value}</p>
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
    lastOpened:
      matchingSessions
        .map((session) => session.last_opened_at)
        .filter((value): value is string => Boolean(value))
        .sort()
        .at(-1) ?? null,
  };
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}
