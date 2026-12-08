"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import {
  ArrowLeft,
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
  X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { useToast, useCopyToClipboard } from "@/components/app/toast";
import {
  ErrorState,
  InlineAlert,
  WorkspaceLoading,
} from "@/components/app/workspace-feedback";
import {
  isSessionSchemaMissing,
  SessionMigrationNotice,
} from "@/components/sessions/session-migration-notice";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { apiFetch } from "@/lib/client-api";
import { useBootstrapQuery, useInvalidateWorkspaceQueries } from "@/lib/queries";
import { sessionCreateSchema } from "@/lib/schemas/session";
import type { BootstrapData, Catalog, CustomerSession, ProductWithImages } from "@/lib/types";
import { cn } from "@/lib/utils";

const vizoraTokens = {
  "--bg-page": "#f7f6f8",
  "--bg-surface": "#ffffff",
  "--bg-chip": "#f7f7f7",
  "--bg-action-chip": "#f8f8f8",
  "--bg-row-selected": "#fafafa",
  "--bg-avatar": "#f4f3f3",
  "--ink-primary": "#111111",
  "--ink-dashboard": "#151515",
  "--ink-secondary": "#777777",
  "--ink-muted": "#999999",
  "--border-card": "#e6e6e6",
  "--border-rule": "#eeeeee",
  "--border-input": "#dddddd",
  "--accent-tan": "#957053",
  "--accent-tan-hover": "#816046",
  "--status-won-bg": "#d5efe1",
  "--status-won-ink": "#3d7a54",
  "--status-neutral-bg": "#f2f1f3",
  "--status-neutral-ink": "#555555",
  "--status-lost-bg": "#fde8e8",
  "--status-lost-ink": "#b04a4a",
} as CSSProperties;

const btnBase =
  "inline-flex h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[30px] px-3.5 text-[12.5px] font-medium transition-[background-color,border-color] duration-150 motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5";
const btnAccent = `${btnBase} bg-[var(--accent-tan)] text-white hover:bg-[var(--accent-tan-hover)]`;
const btnSecondary = `${btnBase} border border-[var(--border-input)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-chip)]`;
const btnChip =
  "inline-flex h-7 items-center rounded-lg border border-[var(--border-card)] bg-[var(--bg-action-chip)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-input)] hover:bg-[var(--bg-chip)] disabled:pointer-events-none disabled:opacity-50";
const fieldControl =
  "w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 text-[13px] text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-tan)] aria-[invalid=true]:border-[var(--status-lost-ink)]";
const input = `${fieldControl} h-9`;
const card = "rounded-[14px] border border-[var(--border-card)] bg-[var(--bg-surface)]";
const cardShadow = "shadow-[0_4px_16px_rgba(17,17,17,0.03)]";
const sectionLabel = "text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]";
const gutter = "px-6 max-[820px]:px-3.5";

type CreatedSession = {
  session: CustomerSession;
  url: string | null;
};
type FormErrors = {
  title?: string;
  productIds?: string;
};

function catalogProductIds(catalog: Catalog) {
  return Array.isArray(catalog.product_order)
    ? catalog.product_order.filter((value): value is string => typeof value === "string")
    : [];
}

// One scroll container per screen: the root never scrolls, the body does.
function Shell({ children }: { children: ReactNode }) {
  return (
    <div style={vizoraTokens}
      className="flex h-[calc(100dvh-3.75rem)] min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--bg-page)] text-[13px] leading-[1.45] text-[var(--ink-dashboard)]">
      {children}
    </div>
  );
}

export function SessionCreateWorkspace({ initialCatalogId }: { initialCatalogId?: string } = {}) {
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

  const initialCatalog = data.catalogs.find(catalog => catalog.id === initialCatalogId);
  return <SessionCreateForm data={data} initialCatalog={initialCatalog} />;
}

function SessionCreateForm({ data, initialCatalog }: { data: BootstrapData; initialCatalog?: Catalog }) {
  const invalidateWorkspaceQueries = useInvalidateWorkspaceQueries();
  const { pushToast } = useToast();
  const { copy, copiedKey } = useCopyToClipboard();
  const [actionError, setActionError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [title, setTitle] = useState(initialCatalog?.cover_title || initialCatalog?.title || "Showroom follow-up");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [assignedSalesperson, setAssignedSalesperson] = useState("");
  const [catalogId, setCatalogId] = useState(initialCatalog?.id ?? "");
  const [query, setQuery] = useState("");
  const [picking, setPicking] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (initialCatalog) {
      const availableIds = new Set(data.products.map(product => product.id));
      return catalogProductIds(initialCatalog).filter(id => availableIds.has(id));
    }
    return data.products.filter(product => product.featured).map(product => product.id);
  });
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

  function applyCatalog(nextCatalogId: string) {
    setCatalogId(nextCatalogId);
    const catalog = data.catalogs.find((item) => item.id === nextCatalogId);
    if (!catalog) return;
    setSelectedIds(catalogProductIds(catalog).filter(id => productById.has(id)));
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

  function clearSelection() {
    setSelectedIds([]);
    setErrors((current) => ({ ...current, productIds: undefined }));
  }

  function openPicker(event: React.MouseEvent<HTMLButtonElement>) {
    opener.current = event.currentTarget;
    setPicking(true);
  }

  async function createSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = sessionCreateSchema.safeParse({
      title,
      publish: (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "publish",
      customerName,
      customerEmail,
      customerPhone,
      assignedSalesperson,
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
        title: result.url ? "Session ready to share" : "Internal session created",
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
    setCustomerEmail("");
    setCustomerPhone("");
    setAssignedSalesperson("");
    setCatalogId("");
    setQuery("");
    setPicking(false);
    setSelectedIds(
      data.products.filter((product) => product.featured).map((product) => product.id),
    );
    setCreated(null);
  }

  const whatsAppText = created
    ? encodeURIComponent(`Here is your Vizora showroom session: ${created.url}`)
    : "";

  if (created && !created.url) {
    return (
      <Shell>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto grid w-full max-w-lg gap-3 p-4 sm:p-6">
            <section className={cn(card, cardShadow, "grid gap-3 p-5")}>
              <p className={sectionLabel}>Internal session</p>
              <h2 className="break-words text-xl font-semibold leading-tight tracking-[-0.02em] text-[var(--ink-primary)]">{created.session.title}</h2>
              <p className="text-[13px] text-[var(--ink-secondary)]">Public access is unpublished. You can publish a customer link from session details.</p>
            </section>
            <Link href={`/sessions?session=${created.session.id}`} className={btnAccent}>Open session details</Link>
            <button type="button" className={btnSecondary} onClick={resetWorkspace}>Create another session</button>
          </div>
        </div>
      </Shell>
    );
  }

  if (created?.url) {
    const url = created.url;
    return (
      <Shell>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto grid w-full max-w-lg gap-3 p-4 sm:p-6">
            <SessionReadyCard
              created={{ ...created, url }}
              copied={copiedKey === "created-session-link"}
              onCopy={() => copy(url, "created-session-link", "Session link copied")}
              whatsAppText={whatsAppText}
            />
            <button type="button" className={btnSecondary} onClick={resetWorkspace}>
              <RotateCcw aria-hidden="true" />
              Create another session
            </button>
          </div>
        </div>
      </Shell>
    );
  }

  const describedBy = [errors.title && "session-title-error", errors.productIds && "session-products-error"].filter(Boolean).join(" ") || undefined;

  return (
    <Shell>
      <header className={cn("flex shrink-0 flex-wrap items-end justify-between gap-4 pt-5 pb-[18px] max-[820px]:pt-4", gutter)}>
        <div>
          <h2 className="text-xl leading-[1.25] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">Create session</h2>
          <p className="mt-0.5 text-[12.5px] text-[var(--ink-secondary)]">Pick products for a customer and share a session link.</p>
        </div>
        <Link href="/sessions" className={btnSecondary}>View sessions</Link>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className={cn("@container grid items-start gap-3 pb-9 max-[820px]:pb-7 md:grid-cols-[minmax(0,1fr)_19rem]", gutter)}>
          {actionError ? (
            <div className="md:col-span-2">
              {isSessionSchemaMissing(actionError) ? (
                <SessionMigrationNotice message={actionError} />
              ) : (
                <InlineAlert tone="danger" title="Session couldn’t be created">
                  {actionError}
                </InlineAlert>
              )}
            </div>
          ) : null}

          <form id="session-create-form" className="grid min-w-0 gap-3" noValidate onSubmit={createSession}>
            <section aria-labelledby="session-details-heading" className={cn(card, "p-4")}>
              <h3 id="session-details-heading" className={cn(sectionLabel, "mb-3")}>Session details</h3>
              <div className="grid grid-cols-1 gap-3 min-[560px]:grid-cols-2">
                <Field id="session-title" label="Project name" error={errors.title}>
                  <input
                    id="session-title"
                    className={input}
                    value={title}
                    onChange={(event) => {
                      setTitle(event.target.value);
                      setErrors((current) => ({ ...current, title: undefined }));
                    }}
                    aria-required="true"
                    aria-invalid={errors.title ? true : undefined}
                    aria-describedby={errors.title ? "session-title-error" : undefined}
                    placeholder="e.g. Mehta residence"
                  />
                </Field>
                <Field id="session-customer" label="Customer">
                  <input id="session-customer" className={input} value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)} placeholder="e.g. Mehta family" />
                </Field>
                <Field id="session-customer-email" label="Customer email">
                  <input id="session-customer-email" className={input} type="email" autoComplete="email" value={customerEmail}
                    onChange={event => setCustomerEmail(event.target.value)} placeholder="name@example.com" />
                </Field>
                <Field id="session-customer-phone" label="Customer phone">
                  <input id="session-customer-phone" className={input} type="tel" autoComplete="tel" value={customerPhone}
                    onChange={event => setCustomerPhone(event.target.value)} placeholder="Phone number" />
                </Field>
                <Field id="session-salesperson" label="Assigned salesperson">
                  <input id="session-salesperson" className={input} autoComplete="name" value={assignedSalesperson}
                    onChange={event => setAssignedSalesperson(event.target.value)} placeholder="Staff member" />
                </Field>
                <Field id="session-catalog" label="Start from catalog"
                  hint="Choosing a catalog replaces the current title and product selection.">
                  <select id="session-catalog" className={input} value={catalogId}
                    onChange={(event) => applyCatalog(event.target.value)} aria-describedby="session-catalog-hint">
                    <option value="">No catalog selected</option>
                    {data.catalogs.map((catalog) => (
                      <option key={catalog.id} value={catalog.id}>
                        {catalog.cover_title || catalog.title}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </section>

            <section aria-labelledby="session-product-heading" className={cn(card, "overflow-hidden")}>
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-rule)] px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <h3 id="session-product-heading" className={sectionLabel}>Products</h3>
                  <span className="inline-flex items-center rounded-3xl bg-[var(--status-neutral-bg)] px-[9px] py-0.5 text-[11px] font-semibold tabular-nums text-[var(--status-neutral-ink)]">
                    {selectedProducts.length} selected
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {selectedProducts.length > 0 && <button type="button" className={btnChip} onClick={clearSelection}>Clear all</button>}
                  <button type="button" className={btnSecondary} onClick={openPicker}><Plus aria-hidden="true" /> Add products</button>
                </div>
              </div>

              {errors.productIds ? (
                <p id="session-products-error" role="alert" className="border-b border-[var(--border-rule)] bg-[var(--status-lost-bg)] px-4 py-2 text-xs text-[var(--status-lost-ink)]">{errors.productIds}</p>
              ) : null}

              {selectedProducts.length ? (
                <ul className="grid divide-y divide-[var(--border-rule)] @2xl:grid-cols-2 @2xl:divide-y-0">
                  {selectedProducts.map((product) => (
                    <li key={product.id} className="flex min-w-0 items-center gap-3 border-[var(--border-rule)] px-4 py-2.5 @2xl:border-b @2xl:odd:border-r">
                      <ProductThumb product={product} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-semibold tabular-nums uppercase tracking-[0.08em] text-[var(--ink-muted)]">{product.sku}</p>
                        <p className="truncate text-[13px] font-semibold text-[var(--ink-primary)]">{product.name}</p>
                        <p className="truncate text-xs text-[var(--ink-secondary)]">{product.finish_color || product.category?.name || "On request"}</p>
                      </div>
                      <button type="button" aria-label={`Remove ${product.name}`} onClick={() => toggleProduct(product.id)}
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-chip)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-focus-ring">
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-5 py-10 text-center">
                  <span className="mx-auto mb-3 grid size-10 place-items-center rounded-lg bg-[var(--bg-avatar)] text-[var(--ink-muted)]"><PackageOpen className="size-5" aria-hidden="true" /></span>
                  <p className="text-[13px] font-semibold text-[var(--ink-primary)]">{data.products.length ? "No products selected" : "No products yet"}</p>
                  <p className="mt-1 text-[12px] text-[var(--ink-muted)]">
                    {data.products.length ? "Add products to include in this customer session." : "Add products before creating a customer session."}
                  </p>
                  {data.products.length > 0 && <button type="button" className={cn(btnAccent, "mt-4")} onClick={openPicker}><Plus aria-hidden="true" /> Add products</button>}
                </div>
              )}
            </section>
          </form>

          <aside aria-label="Session summary" className="min-w-0 md:sticky md:top-0">
            <section className={cn(card, cardShadow, "grid min-w-0 gap-3 p-4")}>
              <h3 className={sectionLabel}>Summary</h3>
              <dl className="grid gap-2.5 border-t border-[var(--border-rule)] pt-3">
                <div className="min-w-0"><dt className="text-[11px] text-[var(--ink-muted)]">Project</dt><dd className="mt-0.5 break-words text-xs font-medium text-[var(--ink-primary)]">{title.trim() || "—"}</dd></div>
                <div className="min-w-0"><dt className="text-[11px] text-[var(--ink-muted)]">Customer</dt><dd className="mt-0.5 break-words text-xs font-medium text-[var(--ink-primary)]">{customerName.trim() || "—"}</dd></div>
                <div className="min-w-0"><dt className="text-[11px] text-[var(--ink-muted)]">Products</dt><dd className="mt-0.5 text-xs font-medium tabular-nums text-[var(--ink-primary)]">{selectedProducts.length}</dd></div>
              </dl>
              <div className="grid gap-2 border-t border-[var(--border-rule)] pt-3">
                <button type="submit" value="publish" form="session-create-form" disabled={busy}
                  className={cn(btnAccent, "w-full")} aria-describedby={describedBy}>
                  <QrCode aria-hidden="true" />
                  {busy ? "Creating…" : "Create and publish session"}
                </button>
                <button type="submit" form="session-create-form" value="internal" disabled={busy} className={cn(btnSecondary, "w-full")}>
                  Create internal session
                </button>
              </div>
            </section>
          </aside>
        </div>
      </div>

      <Sheet open={picking} onOpenChange={setPicking}>
        <SheetContent side="right"
          style={vizoraTokens}
          className="flex h-dvh w-full max-w-none flex-col gap-0 border-0 bg-[var(--bg-page)] p-0 text-[13px] leading-[1.45] text-[var(--ink-dashboard)] sm:w-[min(32rem,90vw)] sm:max-w-none"
          overlayClassName="bg-[rgba(17,17,17,0.28)]"
          closeClassName="hidden"
          onCloseAutoFocus={event => {
            event.preventDefault();
            if (opener.current?.isConnected) opener.current.focus();
          }}>
          <div className="shrink-0 border-b border-[var(--border-rule)] p-3">
            <div className="flex items-center justify-between gap-2">
              <button type="button" className={btnSecondary} onClick={() => setPicking(false)}>
                <ArrowLeft aria-hidden="true" /> Back
              </button>
              <span className="inline-flex items-center rounded-3xl bg-[var(--status-neutral-bg)] px-[9px] py-0.5 text-[11px] font-semibold tabular-nums text-[var(--status-neutral-ink)]">
                {selectedProducts.length} selected
              </span>
            </div>
            <SheetTitle className="mt-3 text-base font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">Add products</SheetTitle>
            <SheetDescription className="mt-0.5 text-xs text-[var(--ink-secondary)]">Search the catalogue and select products for this session.</SheetDescription>
            <div className="mt-3 flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <label htmlFor="session-product-search" className="sr-only">Search products</label>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--ink-muted)]" aria-hidden="true" />
                <input id="session-product-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search products or SKU" className={cn(fieldControl, "h-[30px] rounded-[20px] pl-9 text-xs")} />
              </div>
              {visibleProducts.length > 0 && <button type="button" className={btnChip} onClick={selectVisibleProducts}>Select results</button>}
              <button type="button" className={btnChip} disabled={!selectedIds.length} onClick={clearSelection}>Clear</button>
            </div>
          </div>

          <div role="region" aria-label="Product results" tabIndex={0}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring">
            {visibleProducts.length ? (
              <ul className="grid gap-2">
                {visibleProducts.map((product) => {
                  const selected = selectedIds.includes(product.id);
                  const image = product.images.find((item) => item.is_primary) ?? product.images[0];
                  return (
                    <li key={product.id}>
                      <button type="button" onClick={() => toggleProduct(product.id)} aria-pressed={selected}
                        className={cn(
                          "grid w-full min-w-0 grid-cols-[56px_1fr_auto] items-center gap-3 rounded-[12px] border p-2 text-left transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-focus-ring",
                          selected
                            ? "border-[var(--accent-tan)] bg-[var(--bg-surface)] ring-1 ring-[var(--accent-tan)]"
                            : "border-[var(--border-card)] bg-[var(--bg-surface)] hover:border-[var(--border-input)]",
                        )}>
                        {image ? (
                          <img src={image.public_url} alt="" loading="lazy" className="size-14 rounded-lg border border-[var(--border-card)] object-cover" />
                        ) : (
                          <span className="grid size-14 place-items-center rounded-lg border border-[var(--border-card)] bg-[var(--bg-avatar)] text-[var(--ink-muted)]">
                            <PackageOpen className="size-5" aria-hidden="true" />
                          </span>
                        )}
                        <span className="min-w-0">
                          <span className="block truncate text-[11px] font-semibold tabular-nums uppercase tracking-[0.08em] text-[var(--ink-muted)]">{product.sku}</span>
                          <span className="mt-0.5 block truncate text-[13px] font-semibold text-[var(--ink-primary)]">{product.name}</span>
                          <span className="mt-0.5 block truncate text-xs text-[var(--ink-secondary)]">{product.finish_color || product.category?.name || "On request"}</span>
                        </span>
                        <span aria-hidden="true" className={cn("grid size-8 place-items-center rounded-full border",
                          selected ? "border-[var(--accent-tan)] bg-[var(--accent-tan)] text-white" : "border-[var(--border-input)] text-[var(--ink-muted)]")}>
                          {selected ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="px-5 py-12 text-center">
                <p className="text-[13px] font-semibold text-[var(--ink-primary)]">{data.products.length ? "No matching products" : "No products yet"}</p>
                <p className="mt-1 text-[12px] text-[var(--ink-muted)]">
                  {data.products.length ? "Try a different SKU, product name, category, or tag." : "Add products before creating a customer session."}
                </p>
                {query ? <button type="button" className={cn(btnSecondary, "mt-4")} onClick={() => setQuery("")}>Clear search</button> : null}
              </div>
            )}
          </div>

          <div className="shrink-0 border-t border-[var(--border-rule)] bg-[var(--bg-page)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button type="button" className={cn(btnAccent, "w-full")} onClick={() => setPicking(false)}>
              Done{selectedProducts.length ? ` · ${selectedProducts.length} selected` : ""}
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </Shell>
  );
}

function SessionReadyCard({
  created,
  copied,
  onCopy,
  whatsAppText,
}: {
  created: CreatedSession & { url: string };
  copied: boolean;
  onCopy: () => Promise<boolean>;
  whatsAppText: string;
}) {
  return (
    <section className={cn(card, cardShadow, "overflow-hidden")}>
      <div className="border-b border-[var(--border-rule)] p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[var(--status-won-bg)] text-[var(--status-won-ink)]">
            <CheckCircle2 className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--status-won-ink)]">Session ready</p>
            <h2 className="mt-1 break-words text-xl font-semibold leading-tight tracking-[-0.02em] text-[var(--ink-primary)]">{created.session.title}</h2>
            <p className="mt-1 text-[12.5px] text-[var(--ink-secondary)]">Scan, copy, or send the customer link.</p>
          </div>
        </div>
      </div>
      <div className="grid gap-4 p-5">
        <div className="mx-auto rounded-[12px] border border-[var(--border-card)] bg-white p-3">
          <div role="img" aria-label="QR code for the customer session">
            <QRCodeSVG value={created.url} size={168} level="M" />
          </div>
        </div>
        <div>
          <label htmlFor="session-share-url" className="sr-only">Customer session link</label>
          <textarea id="session-share-url" readOnly value={created.url} rows={3}
            className={cn(fieldControl, "min-h-20 resize-none py-2 text-xs")} />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" className={btnAccent} onClick={() => void onCopy()}>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? "Copied" : "Copy link"}
          </button>
          <a href={`https://wa.me/?text=${whatsAppText}`} target="_blank" rel="noreferrer" className={btnSecondary}>
            <MessageCircle aria-hidden="true" />
            Share on WhatsApp
          </a>
          <a href={created.url} target="_blank" rel="noreferrer" className={btnSecondary}>
            <ExternalLink aria-hidden="true" />
            Open session
          </a>
          <Link href="/sessions" className={cn(btnBase, "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]")}>View sessions</Link>
        </div>
      </div>
    </section>
  );
}

function ProductThumb({ product }: { product: ProductWithImages }) {
  const image = product.images.find((item) => item.is_primary) ?? product.images[0];
  if (!image) {
    return (
      <span className="grid size-11 shrink-0 place-items-center rounded-lg border border-[var(--border-card)] bg-[var(--bg-avatar)] text-[var(--ink-muted)]">
        <PackageOpen className="size-4" aria-hidden="true" />
      </span>
    );
  }
  return <img src={image.public_url} alt="" loading="lazy" className="size-11 shrink-0 rounded-lg border border-[var(--border-card)] object-cover" />;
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
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="text-[11px] font-semibold text-[var(--ink-secondary)]">{label}</label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs leading-5 text-[var(--status-lost-ink)]">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs leading-5 text-[var(--ink-muted)]">{hint}</p>
      ) : null}
    </div>
  );
}