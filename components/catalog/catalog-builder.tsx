"use client";

/* eslint-disable @next/next/no-img-element */

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Link2,
  PackageOpen,
  Save,
  Search,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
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
  {
    eyebrow: "Catalog brief",
    title: "Name the edit",
    label: "Brief",
    description:
      "This text becomes the cover and the first message customers see when the link opens.",
  },
  {
    eyebrow: "Products",
    title: "Choose items",
    label: "Items",
    description: "Pick the SKUs that belong in this customer-facing catalog.",
  },
  {
    eyebrow: "Sequence",
    title: "Arrange the story",
    label: "Order",
    description:
      "Lead with the strongest product images, then group similar materials together.",
  },
  {
    eyebrow: "Share",
    title: "Send the catalog",
    label: "Share",
    description:
      "Save the working edit, export a printable PDF, or create a mobile link for WhatsApp.",
  },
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
  const router = useRouter();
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
      : DEFAULT_CATALOG_TITLE,
  );
  const [coverTitle, setCoverTitle] = useState(
    initialCatalog
      ? normalizeLegacyTitle(
          initialCatalog.cover_title ?? initialCatalog.title,
          DEFAULT_COVER_TITLE,
        )
      : DEFAULT_COVER_TITLE,
  );
  const [description, setDescription] = useState(
    initialCatalog ? getCatalogDescription(initialCatalog) : DEFAULT_CATALOG_DESCRIPTION,
  );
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
  const titleInvalid = activeStep === 0 && !title.trim();
  const coverTitleInvalid = activeStep === 0 && !coverTitle.trim();
  const nextStepDisabled =
    (activeStep === 0 && (titleInvalid || coverTitleInvalid)) ||
    (activeStep === 1 && !selectedIds.length);
  const busy = busyAction !== null;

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
    setActionError(null);
    try {
      const catalog = await apiFetch<Catalog>("/api/catalogs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: activeCatalog?.id,
          title: title.trim(),
          coverTitle: coverTitle.trim(),
          description: description.trim(),
          productIds: selectedIds,
          layoutByProduct: selectedIds.reduce<Record<string, ProductLayout>>(
            (layouts, productId, index) => ({
              ...layouts,
              [productId]: layoutByProduct[productId] ?? (index === 0 ? "hero" : "image"),
            }),
            {},
          ),
        }),
      });
      setActiveCatalog(catalog);
      if (!activeCatalog?.id) router.replace(`/catalog/create-catalog?id=${catalog.id}`);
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
      title={coverTitle || title}
      description={description}
      products={selectedProducts}
      layoutByProduct={layoutByProduct}
    />
  );

  return (
    <div className="grid min-w-0 gap-5">
      {actionError ? (
        <InlineAlert tone="danger" title="Action couldn’t be completed">
          {actionError}
        </InlineAlert>
      ) : null}

      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[176px_minmax(0,1fr)_320px]">
        <BuilderStepRail
          activeStep={activeStep}
          onStepChange={setActiveStep}
          disabled={busy}
        />

        <Card className="min-w-0 overflow-hidden">
          <div className="border-b border-hairline p-5 sm:p-6">
            <p className="uppercase-label text-muted">{currentStep.eyebrow}</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
              {currentStep.title}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-body">
              {currentStep.description}
            </p>
          </div>

          <div className="min-w-0 p-5 sm:p-6">
            {activeStep === 0 ? (
              <div className="grid gap-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    id="catalog-title"
                    label="Catalog title"
                    error={titleInvalid ? "Enter a catalog title." : undefined}
                  >
                    <Input
                      id="catalog-title"
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      aria-invalid={titleInvalid || undefined}
                      aria-describedby={titleInvalid ? "catalog-title-error" : undefined}
                      placeholder="Client Material Edit"
                    />
                  </Field>
                  <Field
                    id="catalog-cover-title"
                    label="Client-facing title"
                    error={coverTitleInvalid ? "Enter a cover title." : undefined}
                  >
                    <Input
                      id="catalog-cover-title"
                      value={coverTitle}
                      onChange={(event) => setCoverTitle(event.target.value)}
                      aria-invalid={coverTitleInvalid || undefined}
                      aria-describedby={
                        coverTitleInvalid ? "catalog-cover-title-error" : undefined
                      }
                      placeholder="Materials for Review"
                    />
                  </Field>
                  <div className="sm:col-span-2">
                    <Field
                      id="catalog-description"
                      label="Short note"
                      hint="Optional context shown below the cover title."
                    >
                      <Textarea
                        id="catalog-description"
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        aria-describedby="catalog-description-hint"
                        className="min-h-28"
                      />
                    </Field>
                  </div>
                </div>
                <div className="flex items-center gap-4 rounded-control border border-hairline bg-surface-soft p-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-control bg-surface-card text-lg font-semibold tabular-nums text-ink">
                    {selectedProducts.length}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink">Items selected</p>
                    <p className="mt-1 text-sm leading-5 text-body">
                      A focused edit is faster to scan and easier to forward.
                    </p>
                  </div>
                </div>
              </div>
            ) : null}

            {activeStep === 1 ? (
              <div className="grid gap-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="relative flex-1">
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
                      className="pl-11"
                    />
                  </div>
                  <Badge variant="outline">{selectedIds.length} selected</Badge>
                </div>

                {availableProducts.length ? (
                  <div className="grid gap-2 sm:grid-cols-2">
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
                          className={`grid min-h-20 min-w-0 grid-cols-[64px_1fr_auto] items-center gap-3 rounded-control border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
                            selected
                              ? "border-accent bg-surface-card"
                              : "border-hairline bg-canvas hover:border-hairline-strong hover:bg-surface-soft"
                          }`}
                        >
                          {image ? (
                            <img
                              src={image.public_url}
                              alt=""
                              className="h-16 w-16 rounded-md object-cover"
                            />
                          ) : (
                            <span className="grid h-16 w-16 place-items-center rounded-md bg-surface-elevated text-muted">
                              <PackageOpen className="size-5" aria-hidden="true" />
                            </span>
                          )}
                          <span className="min-w-0">
                            <span className="uppercase-label block text-muted">
                              {product.sku}
                            </span>
                            <span className="mt-1 block truncate text-sm font-semibold text-ink">
                              {product.name}
                            </span>
                            <span className="mt-1 block truncate text-xs text-body">
                              {product.category?.name ?? "Uncategorized"}
                            </span>
                          </span>
                          <span
                            className={`grid size-9 place-items-center rounded-full border ${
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
                      disabled={busy || !selectedIds.length}
                      onClick={() => createShareLink()}
                    >
                      <Link2 className="size-4" aria-hidden="true" />
                      Create link
                    </Button>
                    <Button
                      variant="outline"
                      loading={busyAction === "save"}
                      disabled={busy || !selectedIds.length}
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
                        coverTitle={coverTitle}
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

          <div className="flex flex-col gap-3 border-t border-hairline bg-surface-soft p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs font-medium text-muted">
              Step {activeStep + 1} of {BUILDER_STEPS.length}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="ghost"
                disabled={activeStep === 0 || busy}
                onClick={() => setActiveStep((step) => Math.max(0, step - 1))}
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                Back
              </Button>
              {activeStep < BUILDER_STEPS.length - 1 ? (
                <Button
                  disabled={nextStepDisabled || busy}
                  onClick={() =>
                    setActiveStep((step) =>
                      Math.min(BUILDER_STEPS.length - 1, step + 1),
                    )
                  }
                >
                  Continue to {BUILDER_STEPS[activeStep + 1].label}
                </Button>
              ) : (
                <Button variant="outline" asChild>
                  <a href="/catalog">Back to library</a>
                </Button>
              )}
            </div>
          </div>
        </Card>

        <aside className="hidden min-w-0 xl:sticky xl:top-6 xl:block">{preview}</aside>
      </div>

      <details className="overflow-hidden rounded-panel border border-hairline bg-surface-soft shadow-xs xl:hidden">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring [&::-webkit-details-marker]:hidden">
          Customer preview
          <ChevronDown className="size-4 text-muted" aria-hidden="true" />
        </summary>
        <div className="border-t border-hairline p-3 sm:p-4">{preview}</div>
      </details>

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

function BuilderStepRail({
  activeStep,
  onStepChange,
  disabled,
}: {
  activeStep: number;
  onStepChange: (step: number) => void;
  disabled: boolean;
}) {
  return (
    <nav aria-label="Catalog builder steps" className="min-w-0">
      <ol className="grid grid-cols-4 gap-2 lg:grid-cols-1">
        {BUILDER_STEPS.map((step, index) => {
          const isActive = index === activeStep;
          const isComplete = index < activeStep;
          return (
            <li key={step.label} className="min-w-0">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onStepChange(index)}
                aria-current={isActive ? "step" : undefined}
                className={`grid min-h-14 w-full min-w-0 grid-cols-[auto_1fr] items-center gap-3 rounded-control border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50 lg:min-h-20 lg:grid-cols-[36px_1fr] lg:items-start ${
                  isActive
                    ? "border-accent bg-surface-card shadow-xs"
                    : "border-transparent text-body hover:border-hairline hover:bg-surface-soft"
                }`}
              >
                <span
                  className={`grid size-8 place-items-center rounded-full text-xs font-semibold ${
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
                <span className="min-w-0">
                  <span
                    className={`block truncate text-xs font-semibold lg:text-sm ${
                      isActive ? "text-ink" : "text-body"
                    }`}
                  >
                    {step.label}
                  </span>
                  <span className="mt-1 hidden text-xs leading-5 text-muted lg:block">
                    {step.title}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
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
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-hairline px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-ink">Customer preview</p>
          <p className="mt-0.5 text-xs text-muted">Live catalog cover and product order</p>
        </div>
        <Badge variant="outline">{products.length} items</Badge>
      </div>
      <div className="max-h-[calc(100dvh-16rem)] overflow-y-auto p-4 scrollbar-thin">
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
          <p className="uppercase-label text-muted">Materials edit</p>
          <h3 className="mt-2 break-words text-2xl font-semibold leading-tight tracking-tight text-ink">
            {title || "Untitled catalog"}
          </h3>
          <p className="mt-3 whitespace-pre-line text-sm leading-6 text-body">
            {description || "Add a short note to introduce this catalog."}
          </p>
          <div className="vizora-stripe mt-5 h-1 w-28" />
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
    if (typeof descriptionValue === "string" && descriptionValue.trim()) {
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
