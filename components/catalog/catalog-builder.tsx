"use client";

/* eslint-disable @next/next/no-img-element */

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Eye,
  Copy,
  Link2,
  PackageOpen,
  Save,
  Search,
  X,
} from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useToast, useCopyToClipboard } from "@/components/app/toast";
import {
  EmptyState,
  ErrorState,
  InlineAlert,
  WorkspaceLoading,
} from "@/components/app/workspace-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/client-api";
import { useBootstrapQuery, useInvalidateWorkspaceQueries } from "@/lib/queries";
import { formatSeconds } from "@/lib/utils";
import type {
  BootstrapData,
  Catalog,
  CatalogSession,
  ProductWithImages,
  Vendor,
} from "@/lib/types";

const PdfDownloadButton = dynamic(
  () => import("./pdf-download-button").then((module) => module.PdfDownloadButton),
  { ssr: false },
);

const DEFAULT_CATALOG_TITLE = "Client Material Edit";
const DEFAULT_COVER_TITLE = "Materials for Review";
const DEFAULT_CATALOG_DESCRIPTION =
  "Curated finishes, material options, and fabrication details prepared for client review.";
const BUILDER_STEPS = [
  { label: "Details", title: "Catalogue details" },
  { label: "Products", title: "Choose products" },
  { label: "Order", title: "Set the product order" },
  { label: "Share", title: "Save or share" },
] as const;
const PRODUCT_LAYOUT_OPTIONS = [
  { id: "hero", label: "Hero", description: "Large lead product with strongest image." },
  { id: "image", label: "Image-led", description: "Big image with concise product details." },
  { id: "compact", label: "Compact", description: "Small card for supporting SKUs." },
  { id: "detail", label: "Detail", description: "Specs and finish information first." },
] as const;

type ProductLayout = (typeof PRODUCT_LAYOUT_OPTIONS)[number]["id"];
type BusyAction = "save" | "share" | null;
type CatalogBuilderProps = { catalogId?: string | null };

export function CatalogBuilder({ catalogId }: CatalogBuilderProps) {
  const { data = null, error: loadError, isLoading, refetch } = useBootstrapQuery();
  const error =
    loadError instanceof Error ? loadError.message : loadError ? "Load failed" : null;

  if (isLoading) return <WorkspaceLoading />;
  if (error && !data) {
    return (
      <ErrorState
        title="Catalog builder unavailable"
        description={error}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!data) {
    return (
      <ErrorState
        title="Catalog data unavailable"
        description="Refresh the workspace to load your products and catalogs."
        onRetry={() => void refetch()}
      />
    );
  }
  if (catalogId && !data.catalogs.some((catalog) => catalog.id === catalogId)) {
    return (
      <ErrorState
        title="Catalog not found"
        description="This catalog may have been removed or is not available in this workspace."
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <CatalogBuilderWorkspace key={catalogId ?? "new"} catalogId={catalogId} data={data} />
  );
}

function CatalogBuilderWorkspace({
  catalogId,
  data,
}: CatalogBuilderProps & { data: BootstrapData }) {
  const invalidateWorkspaceQueries = useInvalidateWorkspaceQueries();
  const { pushToast } = useToast();
  const { copy, copiedKey } = useCopyToClipboard();
  const initialCatalog = catalogId
    ? data.catalogs.find((catalog) => catalog.id === catalogId) ?? null
    : null;
  const initialSelectedIds = initialCatalog
    ? getCatalogProductIds(initialCatalog)
    : data.products.filter((product) => product.featured).map((product) => product.id);
  const [activeCatalog, setActiveCatalog] = useState<Catalog | null>(initialCatalog);
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedIds);
  const [title, setTitle] = useState(
    initialCatalog
      ? normalizeLegacyTitle(initialCatalog.title, DEFAULT_CATALOG_TITLE)
      : "",
  );
  const [coverTitle, setCoverTitle] = useState(
    initialCatalog
      ? normalizeLegacyTitle(
          initialCatalog.cover_title ?? initialCatalog.title,
          DEFAULT_COVER_TITLE,
        )
      : "",
  );
  const [description, setDescription] = useState(
    initialCatalog ? getCatalogDescription(initialCatalog) : "",
  );
  const [previewOpen, setPreviewOpen] = useState(false);
  const stepPanel = useRef<HTMLDivElement>(null);
  const [layoutByProduct, setLayoutByProduct] = useState<Record<string, ProductLayout>>(
    initialCatalog
      ? getCatalogLayoutMap(initialCatalog)
      : createDefaultLayoutMap(initialSelectedIds),
  );
  const [query, setQuery] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState(0);
  const [titleTouched, setTitleTouched] = useState(false);
  const [busyAction, setBusyAction] = useState<BusyAction>(null);

  const productById = useMemo(
    () => new Map(data.products.map((product) => [product.id, product])),
    [data.products],
  );
  const selectedProducts = useMemo(
    () =>
      selectedIds
        .map((id) => productById.get(id))
        .filter((product): product is ProductWithImages => Boolean(product)),
    [productById, selectedIds],
  );
  const availableProducts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return data.products.filter((product) =>
      [product.sku, product.name, product.category?.name ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(normalized),
    );
  }, [data.products, query]);
  const sessionsForCatalog = useMemo(
    () => data.sessions.filter((session) => session.catalog_id === activeCatalog?.id),
    [activeCatalog?.id, data.sessions],
  );

  const currentStep = BUILDER_STEPS[activeStep];
  const hasTitle = Boolean(title.trim());
  const titleInvalid = titleTouched && !hasTitle;
  const displayTitle = coverTitle.trim() || title.trim();
  const canSave = hasTitle && selectedProducts.length > 0;
  const busy = busyAction !== null;

  function canOpenStep(step: number) {
    return step <= activeStep || (hasTitle && (step === 1 || selectedProducts.length > 0));
  }

  function toggleProduct(productId: string) {
    const selected = selectedIds.includes(productId);
    if (selected) {
      setSelectedIds((current) => current.filter((id) => id !== productId));
      setLayoutByProduct((layouts) => {
        const next = { ...layouts };
        delete next[productId];
        return next;
      });
      return;
    }
    setSelectedIds((current) => [...current, productId]);
    setLayoutByProduct((layouts) => ({
      ...layouts,
      [productId]: selectedIds.length === 0 ? "hero" : "image",
    }));
  }

  function setProductLayout(productId: string, layout: ProductLayout) {
    setLayoutByProduct((current) => ({ ...current, [productId]: layout }));
  }

  function moveSelected(productId: string, direction: -1 | 1) {
    setSelectedIds((current) => {
      const next = [...current];
      const index = next.indexOf(productId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= next.length) return current;
      const [id] = next.splice(index, 1);
      next.splice(target, 0, id);
      return next;
    });
  }

  async function persistCatalog() {
    if (!canSave) return null;
    setActionError(null);
    try {
      const catalog = await apiFetch<Catalog>("/api/catalogs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeCatalog?.id,
          title: title.trim(),
          coverTitle: displayTitle,
          description: description.trim(),
          productIds: selectedProducts.map(product => product.id),
          layoutByProduct: selectedProducts.reduce<Record<string, ProductLayout>>(
            (layouts, product, index) => ({
              ...layouts,
              [product.id]: layoutByProduct[product.id] ?? (index === 0 ? "hero" : "image"),
            }),
            {},
          ),
        }),
      });
      setActiveCatalog(catalog);
      if (!activeCatalog?.id) window.history.replaceState(null, "", `/catalog/create-catalog?id=${catalog.id}`);
      await invalidateWorkspaceQueries();
      return catalog;
    } catch (saveError) {
      setActionError(saveError instanceof Error ? saveError.message : "Save failed");
      return null;
    }
  }

  async function saveCurrentCatalog() {
    setBusyAction("save");
    const catalog = await persistCatalog();
    setBusyAction(null);
    if (catalog) {
      pushToast({
        tone: "success",
        title: "Catalog saved",
        description: "Your product selection and layout changes are up to date.",
      });
    }
    return catalog;
  }

  async function createShareLink() {
    setBusyAction("share");
    const catalog = await persistCatalog();
    if (!catalog) {
      setBusyAction(null);
      return;
    }
    try {
      const result = await apiFetch<{ session: CatalogSession; url: string }>(
        "/api/catalog-sessions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ catalogId: catalog.id }),
        },
      );
      setShareUrl(result.url);
      setShareDialogOpen(true);
      await invalidateWorkspaceQueries();
      pushToast({
        tone: "success",
        title: "Share link ready",
        description: "The catalog was saved and is ready to send.",
      });
    } catch (shareError) {
      setActionError(shareError instanceof Error ? shareError.message : "Share failed");
    } finally {
      setBusyAction(null);
    }
  }

  const preview = (
    <BuilderPreview
      vendor={data.vendor}
      title={displayTitle}
      description={description}
      products={selectedProducts}
      layoutByProduct={layoutByProduct}
    />
  );

  return (
    <div className="mx-auto h-[calc(100dvh-3.5rem)] min-w-0 max-w-[96rem] overflow-hidden bg-canvas px-4 pb-3 pt-3 md:px-6">
      <div className="@container flex h-full min-h-0 min-w-0 flex-col gap-3">
        <header className="flex shrink-0 flex-wrap items-end justify-between gap-3">
          <div>
            <Link href="/catalogue" className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-body hover:text-ink focus-visible:outline-2 focus-visible:outline-focus-ring">
              <ArrowLeft size={16} aria-hidden="true" /> Saved catalogues
            </Link>
            <h2 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{activeCatalog ? "Edit catalogue" : "Create catalogue"}</h2>
          </div>
          <Button variant="outline" size="sm" className="@4xl:hidden" onClick={() => setPreviewOpen(true)}>
            <Eye size={16} aria-hidden="true" /> Preview <Badge variant="outline">{selectedProducts.length}</Badge>
          </Button>
        </header>
        {actionError ? (
          <InlineAlert tone="danger" title="Action couldn’t be completed">
            {actionError}
          </InlineAlert>
        ) : null}

        <BuilderStepBar
          activeStep={activeStep}
          onStepChange={step => {
            setActiveStep(step);
            stepPanel.current?.scrollTo({ top: 0 });
          }}
          disabled={busy}
          canOpenStep={canOpenStep}
          count={selectedProducts.length}
        />

        <div className="grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(0,1fr)] gap-4 @4xl:grid-cols-[minmax(0,1.6fr)_minmax(19rem,1fr)]">
          <Card className="flex min-h-0 min-w-0 flex-col overflow-hidden">
            <header className="shrink-0 border-b border-hairline px-4 py-3 sm:px-6">
              <h3 id="catalogue-step-title" className="text-xl font-semibold tracking-tight text-ink">{currentStep.title}</h3>
            </header>

            <div ref={stepPanel} role="region" aria-labelledby="catalogue-step-title" tabIndex={0}
              className="min-h-0 min-w-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 scrollbar-thin focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring sm:p-6">
              {activeStep === 0 && (
                <div className="grid gap-5">
                  <Field id="catalog-title" label="Catalogue name" error={titleInvalid ? "Enter a catalogue name." : undefined}>
                    <Input id="catalog-title" value={title} onChange={event => setTitle(event.target.value)}
                      onBlur={() => setTitleTouched(true)} required aria-invalid={titleInvalid || undefined}
                      aria-describedby={titleInvalid ? "catalog-title-error" : undefined} placeholder="e.g. Kitchen finishes" />
                  </Field>
                  <section aria-labelledby="builder-cover-heading" className="grid gap-4 border-t border-hairline pt-5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h4 id="builder-cover-heading" className="text-sm font-semibold text-ink">Customer cover</h4>
                      <span className="text-xs text-muted">Optional</span>
                    </div>
                    <Field id="catalog-cover-title" label="Cover title" hint="Leave blank to use the catalogue name.">
                      <Input id="catalog-cover-title" value={coverTitle} onChange={event => setCoverTitle(event.target.value)}
                        aria-describedby="catalog-cover-title-hint" placeholder={title || "Same as catalogue name"} />
                    </Field>
                    <Field id="catalog-description" label="Note for the customer">
                      <Textarea id="catalog-description" value={description} onChange={event => setDescription(event.target.value)} rows={3} />
                    </Field>
                  </section>
                </div>
              )}

              {activeStep === 1 ? (
                <div className="grid gap-5">
                  <div className="grid gap-2">
                    <div className="relative min-w-0">
                      <label htmlFor="catalog-product-search" className="sr-only">
                        Search products
                      </label>
                      <Search
                        className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted"
                        aria-hidden="true"
                      />
                      <Input
                        id="catalog-product-search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Search by SKU, product name, or category"
                        className="px-11"
                      />
                      {query && <Button size="icon" variant="ghost" className="absolute right-0 top-0" aria-label="Clear product search" onClick={() => setQuery("")}><X size={16} aria-hidden="true" /></Button>}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      <span>{availableProducts.length} {availableProducts.length === 1 ? "product" : "products"}</span>
                      {selectedProducts.length === 0 && <span>Select at least one product to continue.</span>}
                    </div>
                  </div>

                  {availableProducts.length ? (
                    <div className="grid grid-cols-1 gap-3 min-[460px]:grid-cols-2">
                      {availableProducts.map((product) => {
                        const selected = selectedIds.includes(product.id);
                        const image =
                          product.images.find((item) => item.is_primary) ?? product.images[0];
                        return (
                          <button
                            type="button"
                            key={product.id}
                            onClick={() => toggleProduct(product.id)}
                            aria-pressed={selected}
                            className={`grid min-h-20 min-w-0 grid-cols-[48px_minmax(0,1fr)_24px] items-center gap-2 rounded-control border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
                              selected
                                ? "border-accent bg-surface-card"
                                : "border-hairline bg-canvas hover:border-hairline-strong hover:bg-surface-soft"
                            }`}
                          >
                            {image ? (
                              <img
                                src={image.public_url}
                                alt=""
                                loading="lazy"
                                className="size-12 rounded-md object-cover"
                              />
                            ) : (
                              <span className="grid size-12 place-items-center rounded-md bg-surface-elevated text-muted">
                                <PackageOpen className="size-5" aria-hidden="true" />
                              </span>
                            )}
                            <span className="min-w-0">
                              <span className="line-clamp-2 break-words text-sm font-semibold text-ink">{product.name}</span>
                              <span className="mt-1 block truncate text-xs text-muted">{product.sku}</span>
                              {product.category?.name && <span className="mt-0.5 block truncate text-xs text-muted">{product.category.name}</span>}
                            </span>
                            <span
                              className={`grid size-6 place-items-center rounded-full border ${
                                selected
                                  ? "border-accent bg-accent text-on-primary"
                                  : "border-hairline text-muted"
                              }`}
                              aria-hidden="true"
                            >
                              {selected ? <Check className="size-4" /> : "+"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <EmptyState
                      title="No matching products"
                      description="Try a different SKU, product name, or category."
                      action={
                        <Button variant="outline" onClick={() => setQuery("")}>
                          Clear search
                        </Button>
                      }
                    />
                  )}
                </div>
              ) : null}

              {activeStep === 2 ? (
                <div className="grid gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-body">Set the order customers will see.</p>
                    <Badge variant="outline">{selectedProducts.length} selected</Badge>
                  </div>
                  {selectedProducts.length ? (
                    <ol className="grid gap-3">
                      {selectedProducts.map((product, index) => {
                        const activeLayout =
                          layoutByProduct[product.id] ?? (index === 0 ? "hero" : "image");
                        const image =
                          product.images.find((item) => item.is_primary) ?? product.images[0];
                        return (
                          <li
                            key={product.id}
                            className="grid gap-4 rounded-control border border-hairline bg-canvas p-3 sm:grid-cols-[1fr_180px] sm:items-center"
                          >
                            <div className="grid min-w-0 grid-cols-[56px_1fr_auto] items-center gap-3">
                              {image ? (
                                <img
                                  src={image.public_url}
                                  alt=""
                                  className="size-14 rounded-md object-cover"
                                />
                              ) : (
                                <span className="size-14 rounded-md bg-surface-elevated" />
                              )}
                              <div className="min-w-0">
                                <p className="uppercase-label text-muted">
                                  {index + 1}. {product.sku}
                                </p>
                                <p className="mt-1 truncate text-sm font-semibold text-ink">
                                  {product.name}
                                </p>
                              </div>
                              <div className="flex gap-1">
                                <Button
                                  variant="outline"
                                  size="icon"
                                  disabled={index === 0}
                                  aria-label={`Move ${product.name} up`}
                                  onClick={() => moveSelected(product.id, -1)}
                                >
                                  <ArrowUp className="size-4" aria-hidden="true" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="icon"
                                  disabled={index === selectedProducts.length - 1}
                                  aria-label={`Move ${product.name} down`}
                                  onClick={() => moveSelected(product.id, 1)}
                                >
                                  <ArrowDown className="size-4" aria-hidden="true" />
                                </Button>
                              </div>
                            </div>
                            <Field id={`layout-${product.id}`} label="Display layout">
                              <Select
                                id={`layout-${product.id}`}
                                value={activeLayout}
                                onChange={(event) =>
                                  setProductLayout(
                                    product.id,
                                    event.target.value as ProductLayout,
                                  )
                                }
                              >
                                {PRODUCT_LAYOUT_OPTIONS.map((layout) => (
                                  <option key={layout.id} value={layout.id}>
                                    {layout.label}
                                  </option>
                                ))}
                              </Select>
                            </Field>
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <EmptyState
                      title="No products to arrange"
                      description="Choose at least one product to set the catalog order."
                      action={
                        <Button variant="outline" onClick={() => setActiveStep(1)}>
                          Choose products
                        </Button>
                      }
                    />
                  )}
                </div>
              ) : null}

              {activeStep === 3 ? (
                <div className="grid gap-5">
                  <div className="rounded-control border border-hairline bg-surface-soft p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-ink">Ready to share</p>
                        <p className="mt-1 text-sm text-body">
                          {selectedProducts.length} products in this edit
                        </p>
                      </div>
                      <Badge variant={activeCatalog ? "default" : "outline"}>
                        {activeCatalog ? "Saved catalog" : "Not saved yet"}
                      </Badge>
                    </div>
                    <div className="mt-4 grid gap-2 sm:grid-cols-3">
                      <Button
                        loading={busyAction === "share"}
                        disabled={busy || !canSave}
                        onClick={() => createShareLink()}
                      >
                        <Link2 className="size-4" aria-hidden="true" />
                        Create link
                      </Button>
                      <Button
                        variant="outline"
                        loading={busyAction === "save"}
                        disabled={busy || !canSave}
                        onClick={saveCurrentCatalog}
                      >
                        <Save className="size-4" aria-hidden="true" />
                        Save edit
                      </Button>
                      {data.vendor ? (
                        <PdfDownloadButton
                          vendor={data.vendor}
                          categories={data.categories}
                          products={selectedProducts}
                          title={title}
                          coverTitle={displayTitle}
                          description={description}
                          layoutByProduct={layoutByProduct}
                          variant="outline"
                        />
                      ) : null}
                    </div>
                    <p className="mt-3 text-xs leading-5 text-muted">
                      Creating a link saves the latest edit first. PDF export uses the
                      current product order and layouts.
                    </p>
                  </div>

                  <div className="rounded-control border border-hairline bg-canvas p-4">
                    <p className="uppercase-label text-muted">Behavior signal</p>
                    {sessionsForCatalog.length ? (
                      <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                        <Metric
                          label="Opens"
                          value={String(
                            sessionsForCatalog.reduce(
                              (total, session) => total + session.open_count,
                              0,
                            ),
                          )}
                        />
                        <Metric
                          label="Revisits"
                          value={String(
                            sessionsForCatalog.reduce(
                              (total, session) => total + session.revisit_count,
                              0,
                            ),
                          )}
                        />
                        <Metric
                          label="Time"
                          value={formatSeconds(
                            sessionsForCatalog.reduce(
                              (total, session) => total + session.total_time_seconds,
                              0,
                            ),
                          )}
                        />
                      </div>
                    ) : (
                      <p className="mt-3 text-sm leading-6 text-body">
                        {activeCatalog
                          ? "After sharing, opens, revisits, and time spent will appear here."
                          : "Save this catalog to start tracking customer engagement."}
                      </p>
                    )}
                  </div>
                </div>
              ) : null}
            </div>

          </Card>

          <aside aria-label="Customer preview" className="hidden min-h-0 min-w-0 @4xl:block">{preview}</aside>
        </div>
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="flex h-[min(42rem,92dvh)] max-w-lg flex-col overflow-hidden">
          <DialogHeader className="shrink-0"><DialogTitle>Customer preview</DialogTitle><DialogDescription>Cover and products in customer order.</DialogDescription></DialogHeader>
          <div className="min-h-0 flex-1 overflow-hidden p-4">{preview}</div>
        </DialogContent>
      </Dialog>

      <Dialog open={shareDialogOpen} onOpenChange={setShareDialogOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <p className="uppercase-label mb-2 text-muted">Share link ready</p>
            <DialogTitle>Send this catalog</DialogTitle>
            <DialogDescription>
              This mobile link is ready for WhatsApp. Opens, revisits, and time spent
              will update in the behavior signal panel after customers view it.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-5 px-6 pb-6 sm:px-8 sm:pb-8">
            <div className="rounded-control border border-hairline bg-surface-card p-4">
              <p className="uppercase-label text-muted">Catalog URL</p>
              <a
                href={shareUrl}
                className="mt-3 block break-all text-sm leading-6 text-ink underline-offset-4 hover:underline"
                target="_blank"
                rel="noreferrer"
              >
                {shareUrl}
              </a>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button
                className="flex-1"
                onClick={() => copy(shareUrl, "catalog-builder-share", "Share link copied")}
              >
                {copiedKey === "catalog-builder-share" ? (
                  <Check className="size-4" aria-hidden="true" />
                ) : (
                  <Copy className="size-4" aria-hidden="true" />
                )}
                {copiedKey === "catalog-builder-share" ? "Copied" : "Copy link"}
              </Button>
              <Button variant="outline" className="flex-1" asChild>
                <a href={shareUrl} target="_blank" rel="noreferrer">
                  Open catalog
                </a>
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BuilderStepBar({
  activeStep,
  onStepChange,
  disabled,
  canOpenStep,
  count,
}: {
  activeStep: number;
  onStepChange: (step: number) => void;
  disabled: boolean;
  canOpenStep: (step: number) => boolean;
  count: number;
}) {
  const lastStep = activeStep === BUILDER_STEPS.length - 1;
  return (
    <nav aria-label="Catalogue builder steps" className="grid min-w-0 shrink-0 gap-2 rounded-panel border border-hairline bg-surface-soft p-2 shadow-xs @3xl:grid-cols-[minmax(0,1fr)_auto] @3xl:items-center">
      <ol className="grid grid-cols-4 gap-1">
        {BUILDER_STEPS.map((step, index) => {
          const isActive = index === activeStep;
          const isComplete = index < activeStep;
          return (
            <li key={step.label} className="min-w-0">
              <button
                type="button"
                disabled={disabled || !canOpenStep(index)}
                onClick={() => onStepChange(index)}
                aria-current={isActive ? "step" : undefined}
                className={`flex min-h-14 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-control border px-0.5 py-1 text-center sm:min-h-11 sm:flex-row sm:gap-2 sm:px-2 sm:text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50 ${
                  isActive
                    ? "border-accent bg-surface-card shadow-xs"
                    : "border-transparent text-body hover:border-hairline hover:bg-surface-soft"
                }`}
              >
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                    isActive
                      ? "bg-accent text-on-primary"
                      : isComplete
                        ? "bg-success-soft text-success"
                        : "bg-surface-elevated text-muted"
                  }`}
                  aria-hidden="true"
                >
                  {isComplete ? <Check className="size-4" /> : index + 1}
                </span>
                <span className="min-w-0 break-words text-xs font-semibold">{step.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2 @3xl:border-t-0 @3xl:pt-0">
        <Badge variant="outline">{count} selected</Badge>
        <div className="flex flex-wrap gap-1">
          {activeStep > 0 && <Button size="sm" variant="ghost" disabled={disabled} onClick={() => onStepChange(activeStep - 1)}>
            <ArrowLeft size={16} aria-hidden="true" /> Back
          </Button>}
          {!lastStep && <Button size="sm" disabled={disabled || !canOpenStep(activeStep + 1)} onClick={() => onStepChange(activeStep + 1)}>
              Next <ArrowRight size={16} aria-hidden="true" />
            </Button>}
        </div>
      </div>
    </nav>
  );
}

function BuilderPreview({
  vendor,
  title,
  description,
  products,
  layoutByProduct,
}: {
  vendor: Vendor;
  title: string;
  description: string;
  products: ProductWithImages[];
  layoutByProduct: Record<string, ProductLayout>;
}) {
  return (
    <Card className="flex h-full min-h-0 flex-col overflow-hidden bg-surface-card">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-hairline px-4 py-3">
        <h3 className="text-sm font-semibold text-ink">Customer preview</h3>
        <Badge variant="outline">{products.length} items</Badge>
      </div>
      <div role="region" aria-label="Preview cover and products" tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-surface-soft p-4 scrollbar-thin focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring">
        <div className="flex items-center justify-between gap-3">
          {vendor.logo_url ? (
            <img
              src={vendor.logo_url}
              alt={`${vendor.business_name} logo`}
              className="size-9 object-contain"
            />
          ) : (
            <span className="grid size-9 place-items-center rounded-control bg-ink text-sm font-bold text-on-primary">
              V
            </span>
          )}
          <span className="text-right text-xs font-medium text-body">
            {vendor.business_name}
          </span>
        </div>
        <div className="mt-6">
          <h3 className="mt-2 break-words text-2xl font-semibold leading-tight tracking-tight text-ink">
            {title || "Untitled catalog"}
          </h3>
          {description && <p className="mt-3 whitespace-pre-line text-sm leading-6 text-body">{description}</p>}
        </div>
        <div className="mt-5 grid gap-4">
          {products.map((product, index) => (
            <PreviewProduct
              key={product.id}
              product={product}
              layout={layoutByProduct[product.id] ?? (index === 0 ? "hero" : "image")}
            />
          ))}
          {!products.length ? (
            <div className="rounded-control border border-dashed border-hairline-strong bg-surface-soft px-4 py-8 text-center text-sm text-muted">
              Selected products will appear here.
            </div>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

function PreviewProduct({
  product,
  layout,
}: {
  product: ProductWithImages;
  layout: ProductLayout;
}) {
  const image = product.images.find((item) => item.is_primary) ?? product.images[0];

  if (layout === "hero") {
    return (
      <div className="overflow-hidden rounded-control border border-hairline bg-surface-soft">
        {image ? (
          <img
            src={image.public_url}
            alt={image.alt_text ?? product.name}
            className="aspect-[16/10] w-full object-cover"
          />
        ) : null}
        <div className="p-4">
          <p className="uppercase-label text-muted">{product.sku}</p>
          <p className="mt-1 text-base font-semibold text-ink">{product.name}</p>
          <p className="mt-2 text-xs text-body">Hero product</p>
        </div>
      </div>
    );
  }

  if (layout === "compact") {
    return (
      <div className="grid grid-cols-[56px_1fr] gap-3 border-t border-hairline pt-4">
        {image ? (
          <img
            src={image.public_url}
            alt={image.alt_text ?? product.name}
            className="size-14 rounded-md object-cover"
          />
        ) : (
          <div className="size-14 rounded-md bg-surface-elevated" />
        )}
        <div>
          <p className="uppercase-label text-muted">{product.sku}</p>
          <p className="mt-1 text-sm font-semibold text-ink">{product.name}</p>
          <p className="mt-1 text-xs text-body">Compact SKU</p>
        </div>
      </div>
    );
  }

  if (layout === "detail") {
    return (
      <div className="border-t border-hairline pt-4">
        <p className="uppercase-label text-muted">{product.sku}</p>
        <p className="mt-1 font-semibold text-ink">{product.name}</p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-control border border-hairline bg-surface-soft p-2">
            <p className="uppercase-label text-muted">Material</p>
            <p className="mt-1 text-body-strong">
              {product.material_type || "On request"}
            </p>
          </div>
          <div className="rounded-control border border-hairline bg-surface-soft p-2">
            <p className="uppercase-label text-muted">Finish</p>
            <p className="mt-1 text-body-strong">
              {product.finish_color || "On request"}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="border-t border-hairline pt-4">
      {image ? (
        <img
          src={image.public_url}
          alt={image.alt_text ?? product.name}
          className="aspect-[4/3] w-full rounded-control object-cover"
        />
      ) : null}
      <p className="uppercase-label mt-3 text-muted">{product.sku}</p>
      <p className="mt-1 font-semibold text-ink">{product.name}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {product.tags.slice(0, 2).map((productTag) => (
          <Badge key={productTag} variant="outline">
            {productTag}
          </Badge>
        ))}
      </div>
    </div>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-xs font-semibold text-body-strong">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs leading-5 text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs leading-5 text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-lg font-bold tabular-nums text-ink">{value}</p>
      <p className="uppercase-label mt-1 text-muted">{label}</p>
    </div>
  );
}

function getCatalogDescription(catalog: Catalog) {
  const options = catalog.options;
  if (options && typeof options === "object" && !Array.isArray(options)) {
    const descriptionValue = (options as Record<string, unknown>).description;
    if (typeof descriptionValue === "string") {
      return descriptionValue;
    }
  }
  return DEFAULT_CATALOG_DESCRIPTION;
}

function getCatalogProductIds(catalog: Catalog) {
  return Array.isArray(catalog.product_order)
    ? catalog.product_order.filter((value): value is string => typeof value === "string")
    : [];
}

function getCatalogLayoutMap(catalog: Catalog): Record<string, ProductLayout> {
  const options = catalog.options;
  if (options && typeof options === "object" && !Array.isArray(options)) {
    const value = (options as Record<string, unknown>).layoutByProduct;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return Object.fromEntries(
        Object.entries(value).filter(
          (entry): entry is [string, ProductLayout] =>
            typeof entry[1] === "string" &&
            PRODUCT_LAYOUT_OPTIONS.some((layout) => layout.id === entry[1]),
        ),
      );
    }
  }
  return {};
}

function createDefaultLayoutMap(productIds: string[]) {
  return productIds.reduce<Record<string, ProductLayout>>(
    (layouts, productId, index) => ({
      ...layouts,
      [productId]: index === 0 ? "hero" : "image",
    }),
    {},
  );
}

function normalizeLegacyTitle(value: string | null | undefined, fallback: string) {
  if (!value?.trim() || value.trim() === "Showroom Selection") {
    return fallback;
  }
  return value;
}
