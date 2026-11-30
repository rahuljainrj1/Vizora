"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  PackageOpen,
  Plus,
  QrCode,
  RotateCcw,
  Search,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useToast, useCopyToClipboard } from "@/components/app/toast";
import {
  EmptyState,
  ErrorState,
  InlineAlert,
  WorkspaceLoading,
} from "@/components/app/workspace-feedback";
import {
  isSessionSchemaMissing,
  SessionMigrationNotice,
} from "@/components/sessions/session-migration-notice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/client-api";
import { useBootstrapQuery, useInvalidateWorkspaceQueries } from "@/lib/queries";
import { sessionCreateSchema } from "@/lib/schemas/session";
import type { BootstrapData, CustomerSession, ProductWithImages } from "@/lib/types";

type CreatedSession = {
  session: CustomerSession;
  url: string;
};
type FormErrors = {
  title?: string;
  productIds?: string;
};

export function SessionCreateWorkspace() {
  const { data = null, error: loadError, isLoading, refetch } = useBootstrapQuery();
  const error =
    loadError instanceof Error ? loadError.message : loadError ? "Load failed" : null;

  if (isLoading) return <WorkspaceLoading />;
  if (error && !data) {
    return (
      <ErrorState
        title="Session workspace unavailable"
        description={error}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!data) {
    return (
      <ErrorState
        title="Session data unavailable"
        description="Refresh the workspace to load products and catalogs."
        onRetry={() => void refetch()}
      />
    );
  }

  return <SessionCreateForm data={data} />;
}

function SessionCreateForm({ data }: { data: BootstrapData }) {
  const invalidateWorkspaceQueries = useInvalidateWorkspaceQueries();
  const { pushToast } = useToast();
  const { copy, copiedKey } = useCopyToClipboard();
  const [actionError, setActionError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [title, setTitle] = useState("Showroom follow-up");
  const [customerName, setCustomerName] = useState("");
  const [catalogId, setCatalogId] = useState("");
  const [query, setQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>(
    data.products.filter((product) => product.featured).map((product) => product.id),
  );
  const [created, setCreated] = useState<CreatedSession | null>(null);
  const [busy, setBusy] = useState(false);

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
  const visibleProducts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return data.products.filter((product) =>
      [product.sku, product.name, product.category?.name ?? "", product.tags.join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(normalized),
    );
  }, [data.products, query]);
  const selectedCatalog = data.catalogs.find((catalog) => catalog.id === catalogId);

  function applyCatalog(nextCatalogId: string) {
    setCatalogId(nextCatalogId);
    const catalog = data.catalogs.find((item) => item.id === nextCatalogId);
    if (!catalog) return;
    const productIds = Array.isArray(catalog.product_order)
      ? catalog.product_order.filter((value): value is string => typeof value === "string")
      : [];
    setSelectedIds(productIds);
    setTitle(catalog.cover_title || catalog.title || title);
    setErrors((current) => ({ ...current, title: undefined, productIds: undefined }));
  }

  function toggleProduct(productId: string) {
    setSelectedIds((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId],
    );
    setErrors((current) => ({ ...current, productIds: undefined }));
  }

  function selectVisibleProducts() {
    setSelectedIds((current) => [
      ...new Set([...current, ...visibleProducts.map((product) => product.id)]),
    ]);
    setErrors((current) => ({ ...current, productIds: undefined }));
  }

  async function createSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = sessionCreateSchema.safeParse({
      title,
      customerName,
      catalogId: catalogId || null,
      productIds: selectedIds,
    });
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      setErrors({
        title: fieldErrors.title?.[0],
        productIds: fieldErrors.productIds?.[0],
      });
      return;
    }

    setBusy(true);
    setActionError(null);
    setErrors({});
    try {
      const result = await apiFetch<CreatedSession>("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      setCreated(result);
      await invalidateWorkspaceQueries();
      pushToast({
        tone: "success",
        title: "Session ready to share",
        description: "Copy the link, scan the QR code, or send it on WhatsApp.",
      });
    } catch (createError) {
      setActionError(
        createError instanceof Error ? createError.message : "Session creation failed",
      );
    } finally {
      setBusy(false);
    }
  }

  function resetWorkspace() {
    setActionError(null);
    setErrors({});
    setTitle("Showroom follow-up");
    setCustomerName("");
    setCatalogId("");
    setQuery("");
    setSelectedIds(
      data.products.filter((product) => product.featured).map((product) => product.id),
    );
    setCreated(null);
  }

  const whatsAppText = created
    ? encodeURIComponent(`Here is your Vizora showroom session: ${created.url}`)
    : "";

  return (
    <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <Card className="min-w-0 overflow-hidden">
        <div className="border-b border-hairline p-5 sm:p-6">
          <p className="uppercase-label text-muted">Session details</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink">
            Prepare the follow-up
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-body">
            Add the customer context and products discussed in-showroom. You can share
            the session as soon as it is generated.
          </p>
        </div>

        <form id="session-create-form" noValidate onSubmit={createSession}>
          <div className="grid gap-5 p-5 sm:p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="session-title"
                label="Project name"
                error={errors.title}
                hint="Use a name the customer will recognize."
              >
                <Input
                  id="session-title"
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setErrors((current) => ({ ...current, title: undefined }));
                  }}
                  aria-required="true"
                  aria-invalid={errors.title ? true : undefined}
                  aria-describedby={
                    errors.title ? "session-title-error" : "session-title-hint"
                  }
                  placeholder="e.g. Mehta residence"
                />
              </Field>
              <Field
                id="session-customer"
                label="Customer"
                hint="Optional name for your internal session list."
              >
                <Input
                  id="session-customer"
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  aria-describedby="session-customer-hint"
                  placeholder="e.g. Mehta family"
                />
              </Field>
              <div className="sm:col-span-2">
                <Field
                  id="session-catalog"
                  label="Start from catalog"
                  hint="Choosing a catalog replaces the current title and product selection."
                >
                  <Select
                    id="session-catalog"
                    value={catalogId}
                    onChange={(event) => applyCatalog(event.target.value)}
                    aria-describedby="session-catalog-hint"
                  >
                    <option value="">No catalog selected</option>
                    {data.catalogs.map((catalog) => (
                      <option key={catalog.id} value={catalog.id}>
                        {catalog.cover_title || catalog.title}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </div>
          </div>

          <div className="border-t border-hairline p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="uppercase-label text-muted">Products</p>
                <h3 className="mt-2 text-lg font-semibold text-ink">
                  Choose the session shortlist
                </h3>
              </div>
              <Badge variant="outline">{selectedIds.length} selected</Badge>
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <label htmlFor="session-product-search" className="sr-only">
                  Search products
                </label>
                <Search
                  className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <Input
                  id="session-product-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search by SKU, product, category, or tag"
                  className="pl-11"
                />
              </div>
              {visibleProducts.length ? (
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" onClick={selectVisibleProducts}>
                    Select results
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!selectedIds.length}
                    onClick={() => {
                      setSelectedIds([]);
                      setErrors((current) => ({ ...current, productIds: undefined }));
                    }}
                  >
                    Clear
                  </Button>
                </div>
              ) : null}
            </div>

            {visibleProducts.length ? (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {visibleProducts.map((product) => {
                  const selected = selectedIds.includes(product.id);
                  const image =
                    product.images.find((item) => item.is_primary) ?? product.images[0];
                  return (
                    <button
                      key={product.id}
                      type="button"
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
                          className="size-16 rounded-md object-cover"
                        />
                      ) : (
                        <span className="grid size-16 place-items-center rounded-md bg-surface-elevated text-muted">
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
                          {product.finish_color || product.category?.name || "On request"}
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
                        {selected ? (
                          <Check className="size-4" />
                        ) : (
                          <Plus className="size-4" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mt-4">
                <EmptyState
                  icon={<Search className="size-5" aria-hidden="true" />}
                  title={data.products.length ? "No matching products" : "No products yet"}
                  description={
                    data.products.length
                      ? "Try a different SKU, product name, category, or tag."
                      : "Add products before creating a customer session."
                  }
                  action={
                    query ? (
                      <Button variant="outline" onClick={() => setQuery("")}>
                        Clear search
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            )}
            {errors.productIds ? (
              <p id="session-products-error" className="mt-3 text-xs leading-5 text-danger">
                {errors.productIds}
              </p>
            ) : null}
          </div>
        </form>
      </Card>

      <aside className="grid min-w-0 content-start gap-4 xl:sticky xl:top-6">
        {created ? (
          <SessionReadyCard
            created={created}
            copied={copiedKey === "created-session-link"}
            onCopy={() =>
              copy(created.url, "created-session-link", "Session link copied")
            }
            whatsAppText={whatsAppText}
          />
        ) : null}

        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="uppercase-label text-muted">Selection summary</p>
            <Badge variant="outline">{selectedProducts.length} items</Badge>
          </div>
          <h2 className="mt-3 text-xl font-semibold tracking-tight text-ink">
            {title.trim() || "Untitled session"}
          </h2>
          <p className="mt-1 text-sm text-body">
            {customerName.trim() || "No customer name added"}
          </p>
          {selectedCatalog ? (
            <p className="mt-2 text-xs text-muted">
              From {selectedCatalog.cover_title || selectedCatalog.title}
            </p>
          ) : null}

          {selectedProducts.length ? (
            <ul className="mt-4 divide-y divide-hairline border-y border-hairline">
              {selectedProducts.slice(0, 4).map((product) => (
                <li key={product.id} className="flex items-center gap-3 py-3">
                  <ProductThumb product={product} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {product.name}
                    </p>
                    <p className="uppercase-label mt-1 text-muted">{product.sku}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-control border border-dashed border-hairline-strong bg-surface-soft p-4 text-sm leading-6 text-body">
              Select at least one product to generate a session.
            </p>
          )}
          {selectedProducts.length > 4 ? (
            <p className="mt-2 text-xs text-muted">
              +{selectedProducts.length - 4} more products
            </p>
          ) : null}

          {created ? (
            <Button className="mt-5 w-full" variant="outline" onClick={resetWorkspace}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Create another session
            </Button>
          ) : (
            <Button
              type="submit"
              form="session-create-form"
              className="mt-5 w-full"
              loading={busy}
              aria-describedby={
                errors.title || errors.productIds
                  ? "session-title-error session-products-error"
                  : undefined
              }
            >
              <QrCode className="size-4" aria-hidden="true" />
              {busy ? "Generating…" : "Generate session"}
            </Button>
          )}
          <p className="mt-3 text-xs leading-5 text-muted">
            The customer link opens without login and preserves shortlist, notes, and
            revisit continuity.
          </p>
        </Card>
      </aside>

      {actionError ? (
        <div className="xl:col-span-2">
          {isSessionSchemaMissing(actionError) ? (
            <SessionMigrationNotice message={actionError} />
          ) : (
            <InlineAlert tone="danger" title="Session couldn’t be created">
              {actionError}
            </InlineAlert>
          )}
        </div>
      ) : null}
    </div>
  );
}

function SessionReadyCard({
  created,
  copied,
  onCopy,
  whatsAppText,
}: {
  created: CreatedSession;
  copied: boolean;
  onCopy: () => Promise<boolean>;
  whatsAppText: string;
}) {
  return (
    <Card className="overflow-hidden border-success/25">
      <div className="border-b border-hairline p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-control bg-success-soft text-success">
            <CheckCircle2 className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="uppercase-label text-success">Session ready</p>
            <h2 className="mt-1 text-lg font-semibold text-ink">
              {created.session.title}
            </h2>
            <p className="mt-1 text-sm text-body">Scan, copy, or send the customer link.</p>
          </div>
        </div>
      </div>
      <div className="grid gap-4 p-5">
        <div className="mx-auto rounded-control border border-hairline bg-white p-3">
          <div role="img" aria-label="QR code for the customer session">
            <QRCodeSVG value={created.url} size={168} level="M" />
          </div>
        </div>
        <div>
          <label htmlFor="session-share-url" className="sr-only">
            Customer session link
          </label>
          <Textarea
            id="session-share-url"
            readOnly
            value={created.url}
            className="min-h-20 text-xs"
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
          <Button onClick={onCopy}>
            {copied ? (
              <Check className="size-4" aria-hidden="true" />
            ) : (
              <Copy className="size-4" aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy link"}
          </Button>
          <Button variant="outline" asChild>
            <a
              href={`https://wa.me/?text=${whatsAppText}`}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              Share on WhatsApp
            </a>
          </Button>
          <Button variant="outline" asChild>
            <a href={created.url} target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" aria-hidden="true" />
              Open session
            </a>
          </Button>
          <Button variant="ghost" asChild>
            <Link href="/sessions">View sessions</Link>
          </Button>
        </div>
      </div>
    </Card>
  );
}

function ProductThumb({ product }: { product: ProductWithImages }) {
  const image = product.images.find((item) => item.is_primary) ?? product.images[0];
  if (!image) {
    return (
      <span className="grid size-11 shrink-0 place-items-center rounded-md bg-surface-elevated text-muted">
        <PackageOpen className="size-4" aria-hidden="true" />
      </span>
    );
  }
  return <img src={image.public_url} alt="" className="size-11 shrink-0 rounded-md object-cover" />;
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
