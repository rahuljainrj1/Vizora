"use client";

/* eslint-disable @next/next/no-img-element */

import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  Edit3,
  ImageIcon,
  Package,
  Plus,
  Search,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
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
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/option-select";
import { apiFetch } from "@/lib/client-api";
import { ProductPhotoUploadError, saveProductEntry } from "@/lib/product-editor";
import { cn } from "@/lib/utils";
import {
  queryKeys,
  useBootstrapQuery,
  useInvalidateWorkspaceQueries,
} from "@/lib/queries";
import type { BootstrapData, ProductWithImages } from "@/lib/types";
import {
  ProductFormDialog,
  type ProductFormPayload,
} from "./product-form-dialog";

export function ProductDashboard({ initialAdd = false }: { initialAdd?: boolean }) {
  const { isOwner } = useWorkspaceRole();
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const { copy, copiedKey } = useCopyToClipboard();
  const {
    data = null,
    error: loadError,
    isLoading,
    refetch,
  } = useBootstrapQuery();
  const invalidateWorkspaceQueries = useInvalidateWorkspaceQueries();
  const [busy, setBusy] = useState(false);
  const [aiBusyProductId, setAiBusyProductId] = useState<string | null>(null);
  const [reorderBusyId, setReorderBusyId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(initialAdd);
  const [createdProductId, setCreatedProductId] = useState<string>();
  const [formError, setFormError] = useState("");
  const [editingProduct, setEditingProduct] = useState<ProductWithImages | null>(null);
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [tag, setTag] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeImageId, setActiveImageId] = useState<string | null>(null);

  const tags = useMemo(() => {
    const allTags = new Set<string>();
    data?.products.forEach((product) =>
      product.tags.forEach((productTag) => allTags.add(productTag)),
    );
    return Array.from(allTags).sort();
  }, [data?.products]);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return (data?.products ?? []).filter((product) => {
      const matchesQuery =
        !normalizedQuery ||
        [product.sku, product.name, product.description ?? "", product.tags.join(" ")]
          .join(" ")
          .toLowerCase()
          .includes(normalizedQuery);
      const matchesCategory =
        categoryId === "all" || product.category_id === categoryId;
      const matchesTag = tag === "all" || product.tags.includes(tag);
      return matchesQuery && matchesCategory && matchesTag;
    });
  }, [categoryId, data?.products, query, tag]);

  const selectedProduct =
    filteredProducts.find((product) => product.id === selectedId) ??
    filteredProducts[0] ??
    null;
  const originalIndex = selectedProduct
    ? (data?.products.findIndex((product) => product.id === selectedProduct.id) ?? -1)
    : -1;
  const activeImage =
    selectedProduct?.images.find((image) => image.id === activeImageId) ??
    selectedProduct?.images.find((image) => image.is_primary) ??
    selectedProduct?.images[0] ??
    null;

  const hasActiveFilters =
    Boolean(query.trim()) || categoryId !== "all" || tag !== "all";

  function clearFilters() {
    setQuery("");
    setCategoryId("all");
    setTag("all");
  }

  function openCreateDialog() {
    setCreatedProductId(undefined);
    setFormError("");
    setEditingProduct(null);
    setDialogOpen(true);
  }

  function openEditDialog(product: ProductWithImages) {
    setCreatedProductId(undefined);
    setFormError("");
    setEditingProduct(product);
    setDialogOpen(true);
  }

  function selectProduct(productId: string) {
    setSelectedId(productId);
  }

  async function saveProduct(payload: ProductFormPayload, files: File[]) {
    setBusy(true);
    setFormError("");
    try {
      const product = await saveProductEntry(payload, files, editingProduct?.id ?? createdProductId);

      setSelectedId(product.id);
      setDialogOpen(false);
      setCreatedProductId(undefined);
      setEditingProduct(null);
      await invalidateWorkspaceQueries();
      pushToast({
        tone: "success",
        title: editingProduct ? "Product updated" : "Product created",
        description: `${product.name} is ready in your library.`,
      });
    } catch (saveError) {
      if (saveError instanceof ProductPhotoUploadError && !editingProduct) setCreatedProductId(saveError.product.id);
      setFormError(saveError instanceof Error ? saveError.message : "Couldn’t save the product.");
    } finally {
      setBusy(false);
    }
  }

  async function moveProduct(productId: string, direction: -1 | 1) {
    if (!data) return;
    const products = [...data.products];
    const index = products.findIndex((product) => product.id === productId);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= products.length) return;

    setReorderBusyId(productId);
    const [product] = products.splice(index, 1);
    products.splice(targetIndex, 0, product);
    queryClient.setQueryData<BootstrapData>(queryKeys.bootstrap, {
      ...data,
      products,
    });

    try {
      const updated = await apiFetch<BootstrapData>("/api/products/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productIds: products.map((item) => item.id) }),
      });
      queryClient.setQueryData<BootstrapData>(queryKeys.bootstrap, updated);
      pushToast({ tone: "success", title: "Product order updated" });
    } catch (reorderError) {
      pushToast({
        tone: "error",
        title: "Couldn’t reorder products",
        description:
          reorderError instanceof Error ? reorderError.message : "Please try again.",
      });
      await invalidateWorkspaceQueries();
    } finally {
      setReorderBusyId(null);
    }
  }

  async function enrichProduct(product: ProductWithImages) {
    if (!product.images.length) {
      pushToast({
        tone: "error",
        title: "Add an image first",
        description: "Upload at least one product image before AI polish.",
      });
      return;
    }

    setAiBusyProductId(product.id);
    try {
      await apiFetch(`/api/products/${product.id}/ai-enrich`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          generateMetadata: true,
          removeBackground: true,
          writeMode: "update",
        }),
      });
      await invalidateWorkspaceQueries();
      pushToast({
        tone: "success",
        title: "Product polished",
        description: "The image and product details have been updated.",
      });
    } catch (aiError) {
      pushToast({
        tone: "error",
        title: "AI polish failed",
        description: aiError instanceof Error ? aiError.message : "Please try again.",
      });
    } finally {
      setAiBusyProductId(null);
    }
  }

  if (isLoading) return <WorkspaceLoading />;

  if (loadError && !data) {
    return (
      <ErrorState
        title="Couldn’t load products"
        description={
          loadError instanceof Error ? loadError.message : "Please try again."
        }
        onRetry={() => void refetch()}
      />
    );
  }

  const emptyDetail = (
    <EmptyState
      icon={<Package className="size-5" aria-hidden="true" />}
      title={filteredProducts.length ? "Select a product" : "No products in this view"}
      description={
        filteredProducts.length
          ? "Choose a SKU from the list to review its imagery, specifications, and finish options."
          : "Clear the filters or add your first showroom SKU to get started."
      }
      action={
        hasActiveFilters ? (
          <Button variant="outline" onClick={clearFilters}>
            Clear filters
          </Button>
        ) : isOwner ? (
          <Button onClick={openCreateDialog}>
            <Plus className="size-4" aria-hidden="true" />
            Add product
          </Button>
        ) : undefined
      }
    />
  );

  return (
    <div className="grid gap-4">
      <WorkspaceSplitView
        listLabel="Product list"
        detailLabel={selectedProduct?.name ?? "Product details"}
        emptyDetail={emptyDetail}
        list={
          <div className="min-h-full">
            <div className="sticky top-0 z-10 space-y-3 border-b border-hairline bg-surface-soft/95 p-4 backdrop-blur-md">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <p className="text-detail font-semibold text-ink">
                    {filteredProducts.length} {filteredProducts.length === 1 ? "product" : "products"}
                  </p>
                  {!isOwner ? <Badge variant="outline">Read-only</Badge> : null}
                </div>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-action font-semibold text-body hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    Clear
                  </button>
                ) : null}
              </div>

              <label className="relative block">
                <span className="sr-only">Search products</span>
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search SKU, name, or tag"
                  className="pl-10"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <OptionSelect
                  label="Filter by category"
                  value={categoryId}
                  onValueChange={setCategoryId}
                  options={[{ value: "all", label: "All categories" }, ...(data?.categories ?? []).map(category => ({ value: category.id, label: category.name }))]}
                />
                <OptionSelect
                  label="Filter by tag"
                  value={tag === "all" ? "all" : `tag:${tag}`}
                  onValueChange={value => setTag(value === "all" ? "all" : value.slice(4))}
                  options={[{ value: "all", label: "All tags" }, ...tags.map(item => ({ value: `tag:${item}`, label: item }))]}
                />
              </div>

              {isOwner ? (
                <Button onClick={openCreateDialog} className="w-full">
                  <Plus className="size-4" aria-hidden="true" />
                  Add product
                </Button>
              ) : null}
            </div>

            <div className="divide-y divide-hairline">
              {filteredProducts.map((product) => {
                const image = product.images[0];
                const active = product.id === selectedId;
                return (
                  <button
                    key={product.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectProduct(product.id)}
                    className={cn(
                      "relative flex min-h-[84px] w-full items-center gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring",
                      active ? "bg-accent-soft/70" : "hover:bg-surface-card",
                    )}
                  >
                    {active ? (
                      <span
                        className="absolute inset-y-3 left-0 w-0.5 rounded-full bg-accent"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-control border border-hairline bg-surface-card text-muted">
                      {image ? (
                        <img
                          src={image.public_url}
                          alt=""
                          className="size-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="size-5" aria-hidden="true" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-caption font-semibold text-muted">
                          {product.sku}
                        </span>
                        {product.featured ? (
                          <Star className="size-3.5 shrink-0 fill-accent text-accent" aria-label="Featured" />
                        ) : null}
                      </span>
                      <span className="mt-1 block truncate text-detail font-semibold text-ink">
                        {product.name}
                      </span>
                      <span className="mt-1 block truncate text-caption text-muted">
                        {product.category?.name ?? "Uncategorized"}
                        {product.options.length ? ` · ${product.options.length} finishes` : ""}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
                  </button>
                );
              })}
            </div>

            {!filteredProducts.length ? (
              <div className="p-4">
                <EmptyState
                  icon={<Search className="size-5" aria-hidden="true" />}
                  title="No matching products"
                  description="Try a different search or clear your filters."
                  action={
                    <Button variant="outline" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  }
                  className="min-h-48"
                />
              </div>
            ) : null}
          </div>
        }
        detail={
          selectedProduct ? (
            <article className="grid gap-6">
              <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="uppercase-label text-muted">{selectedProduct.sku}</p>
                    {selectedProduct.featured ? (
                      <Badge variant="accent">
                        <Star className="mr-1 size-3 fill-current" aria-hidden="true" />
                        Featured
                      </Badge>
                    ) : null}
                  </div>
                  <h2 className="mt-2 text-h2 font-semibold leading-tight tracking-[-0.025em] text-ink">
                    {selectedProduct.name}
                  </h2>
                  <p className="mt-2 text-detail text-muted">
                    {selectedProduct.category?.name ?? "Uncategorized"}
                  </p>
                </div>
                {isOwner ? (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => openEditDialog(selectedProduct)}>
                      <Edit3 className="size-4" aria-hidden="true" />
                      Edit
                    </Button>
                    <Button
                      variant="secondary"
                      loading={aiBusyProductId === selectedProduct.id}
                      disabled={!selectedProduct.images.length}
                      onClick={() => void enrichProduct(selectedProduct)}
                    >
                      <Sparkles className="size-4" aria-hidden="true" />
                      AI polish
                    </Button>
                  </div>
                ) : null}
              </header>

              <div className="grid gap-3">
                <div className="relative aspect-[16/10] overflow-hidden rounded-panel border border-hairline bg-surface-card">
                  {activeImage ? (
                    <img
                      src={activeImage.public_url}
                      alt={activeImage.alt_text ?? selectedProduct.name}
                      className="size-full object-cover"
                    />
                  ) : (
                    <div className="grid size-full place-items-center text-muted">
                      <div className="text-center">
                        <ImageIcon className="mx-auto size-8" aria-hidden="true" />
                        <p className="mt-3 text-detail">No product image</p>
                      </div>
                    </div>
                  )}
                </div>
                {selectedProduct.images.length > 1 ? (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {selectedProduct.images.map((image, index) => (
                      <button
                        key={image.id}
                        type="button"
                        aria-label={`View image ${index + 1}`}
                        aria-pressed={activeImage?.id === image.id}
                        onClick={() => setActiveImageId(image.id)}
                        className={cn(
                          "size-16 shrink-0 overflow-hidden rounded-control border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                          activeImage?.id === image.id
                            ? "border-accent"
                            : "border-transparent hover:border-hairline-strong",
                        )}
                      >
                        <img
                          src={image.public_url}
                          alt=""
                          className="size-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <section aria-labelledby="product-specifications" className="grid gap-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 id="product-specifications" className="text-detail font-semibold text-ink">
                    Specifications
                  </h3>
                  <button
                    type="button"
                    disabled={!selectedProduct.sku}
                    onClick={() => { if (selectedProduct.sku) void copy(selectedProduct.sku, selectedProduct.id, "SKU copied"); }}
                    className="inline-flex min-h-11 items-center gap-2 rounded-control px-2 text-action font-medium text-body hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    {copiedKey === selectedProduct.id ? (
                      <Check className="size-3.5 text-success" aria-hidden="true" />
                    ) : (
                      <Copy className="size-3.5" aria-hidden="true" />
                    )}
                    Copy SKU
                  </button>
                </div>
                <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-control border border-hairline bg-hairline sm:grid-cols-4">
                  {[
                    ["Material", selectedProduct.material_type],
                    ["Finish", selectedProduct.finish_color],
                    ["Images", `${selectedProduct.images.length}`],
                    ["Updated", formatDate(selectedProduct.updated_at)],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0 bg-surface-soft p-3.5">
                      <dt className="text-caption text-muted">{label}</dt>
                      <dd className="mt-1 text-detail font-medium text-ink [overflow-wrap:anywhere]" title={value ?? undefined}>
                        {value || "—"}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>

              {selectedProduct.description ? (
                <section className="grid gap-2">
                  <h3 className="text-detail font-semibold text-ink">Description</h3>
                  <p className="whitespace-pre-line text-detail leading-6 text-body">
                    {selectedProduct.description}
                  </p>
                </section>
              ) : null}

              {selectedProduct.tags.length ? (
                <section className="grid gap-3">
                  <h3 className="text-detail font-semibold text-ink">Tags</h3>
                  <div className="flex flex-wrap gap-2">
                    {selectedProduct.tags.map((productTag) => (
                      <Badge key={productTag} variant="outline">
                        {productTag}
                      </Badge>
                    ))}
                  </div>
                </section>
              ) : null}

              <section className="grid gap-3">
                <h3 className="text-detail font-semibold text-ink">Finish options</h3>
                {selectedProduct.options.length ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {selectedProduct.options.map((option) => {
                      const linkedImage = selectedProduct.images.find(
                        (image) => image.id === option.image_id,
                      );
                      return (
                        <div
                          key={option.id}
                          className="flex items-center gap-3 rounded-control border border-hairline bg-surface-soft p-3"
                        >
                          <span
                            className="size-10 shrink-0 overflow-hidden rounded-lg border border-hairline bg-surface-card"
                            style={option.finish_color ? { backgroundColor: option.finish_color } : undefined}
                          >
                            {linkedImage ? (
                              <img
                                src={linkedImage.public_url}
                                alt=""
                                className="size-full object-cover"
                              />
                            ) : null}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-detail font-medium text-ink">
                              {option.label}
                            </span>
                            <span className="mt-0.5 block truncate text-caption text-muted">
                              {option.finish_color || "Finish option"}
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-control border border-dashed border-hairline bg-surface-soft p-4 text-detail text-muted">
                    No finish options added for this SKU.
                  </p>
                )}
              </section>

              {isOwner ? (
                <footer className="flex flex-col gap-3 border-t border-hairline pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-caption text-muted">Changes the order used across workspace lists.</p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      loading={reorderBusyId === selectedProduct.id}
                      disabled={originalIndex <= 0}
                      onClick={() => void moveProduct(selectedProduct.id, -1)}
                    >
                      <ArrowUp className="size-4" aria-hidden="true" />
                      Move up
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      loading={reorderBusyId === selectedProduct.id}
                      disabled={originalIndex === (data?.products.length ?? 0) - 1}
                      onClick={() => void moveProduct(selectedProduct.id, 1)}
                    >
                      <ArrowDown className="size-4" aria-hidden="true" />
                      Move down
                    </Button>
                  </div>
                </footer>
              ) : null}
            </article>
          ) : null
        }
      />

      {isOwner && dialogOpen ? (
        <ProductFormDialog
          open={dialogOpen}
          product={editingProduct}
          categories={data?.categories ?? []}
          busy={busy}
          error={formError}
          onOpenChange={open => {
            if (!open && createdProductId) void invalidateWorkspaceQueries();
            setDialogOpen(open);
          }}
          onSubmit={saveProduct}
        />
      ) : null}
    </div>
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  }).format(date);
}
