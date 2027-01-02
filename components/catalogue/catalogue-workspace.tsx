"use client";

/* eslint-disable @next/next/no-img-element -- Existing product images use private signed URLs. */

import { rateSummary } from "@/lib/catalogue/railing.mjs";
import { Pagination } from "@/components/ui/pagination";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState, InlineAlert } from "@/components/app/workspace-feedback";
import { Table, TableCell } from "@/components/ui/table";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Boxes, ChevronRight, FileText, Grid2X2, ImageIcon, List, Pencil, Trash2, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { OptionSelect } from "@/components/ui/option-select";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useWorkspaceRole } from "@/components/app/workspace-role-context";
import { useIsMobile } from "@/hooks/use-mobile";
import { workspaceFetch } from "@/lib/client-api";
import { useWorkspaceScope } from "@/components/app/query-provider";
import { readProductColour } from "@/lib/product-colour";
import { cn } from "@/lib/utils";
import { useBootstrapQuery, useInvalidateWorkspaceQueries } from "@/lib/queries";
import { taxonomy } from "@/lib/catalogue/identification.mjs";
import type { CatalogueJob, CatalogueProduct, ProductPage, ReviewCandidate } from "@/lib/catalogue/types";
import { ProductFormDialog, type ProductFormPayload } from "@/components/products/product-form-dialog";
import { ProductPhotoUploadError, saveProductEntry } from "@/lib/product-editor";
import { SourcePagePreview } from "./source-page-preview";
import { UploadDialog } from "./upload-dialog";
import { ReviewDialog, catalogueAction } from "./review-dialog";
import { useCatalogueImportNotifications } from "./import-notifications";

const endpoint = "/api/catalogue";
const size = 24;
const date = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: "medium" });
const statusLabel = (status: string) => status.replaceAll("_", " ").replace(/^./, letter => letter.toUpperCase());

// Exact values from the Vizora mockup's :root, plus status tokens used across the app.

const btnAccent = buttonVariants({ variant: "warm", size: "compact" });
const btnSecondary = buttonVariants({ variant: "outline", size: "compact" });
const btnChip = buttonVariants({ variant: "chip", size: "chip" });
const iconBtn = "inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-chip)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-focus-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4";
const sectionLabel = "vizora-section-label";
const card = "vizora-panel";
const gutter = "vizora-page-gutter";

const tone = {
  won: "bg-[var(--status-won-bg)] text-[var(--status-won-ink)]",
  neutral: "bg-[var(--status-neutral-bg)] text-[var(--status-neutral-ink)]",
  warn: "bg-[var(--status-sent-bg)] text-[var(--status-sent-ink)]",
  lost: "bg-[var(--status-lost-bg)] text-[var(--status-lost-ink)]",
  info: "bg-[var(--status-info-bg)] text-[var(--status-info-ink)]",
} as const;

const availability: Record<string, { label: string; className: string }> = {
  active: { label: "Active", className: tone.won },
  archived: { label: "Archived", className: tone.neutral },
};

function formatPrice(price?: string | null, currency?: string | null, unit?: string | null) {
  const raw = price?.trim();
  if (!raw) return "";
  const amount = Number(raw.replace(/,/g, ""));
  let text = [currency?.trim(), raw].filter(Boolean).join(" ");
  if (Number.isFinite(amount) && currency && /^[A-Za-z]{3}$/.test(currency.trim())) {
    try {
      text = new Intl.NumberFormat(undefined, { style: "currency", currency: currency.trim().toUpperCase(),
        minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(amount);
    } catch { /* unknown currency code: keep the plain text */ }
  }
  return unit?.trim() ? `${text} / ${unit.trim()}` : text;
}

const hasSkuConflict = (candidate: ReviewCandidate) => candidate.duplicates.some(item => item.reason === "Matching SKU" || item.reason === "Matching candidate SKU");

type Metrics = { total: number; active: number; draft: number; pending: number };

function useCatalogue<T>(view: string, params: Record<string, string> = {}, enabled = true) {
  const scope = useWorkspaceScope();
  const query = new URLSearchParams({ view, ...Object.fromEntries(Object.entries(params).filter(([, value]) => value)) });
  return useQuery({
    queryKey: ["product-catalogue", query.toString()],
    queryFn: ({ signal }) => workspaceFetch<T>(scope, endpoint + "?" + query, { signal }),
    meta: { persist: true },
    gcTime: 30 * 60_000,
    refetchInterval: view === "jobs" || view === "metrics" ? 4000 : false,
    enabled,
  });
}

export function CatalogueWorkspace({ initialTab, initialUpload = false }: { initialTab: "products" | "documents" | "review"; initialUpload?: boolean }) {
  const { isOwner } = useWorkspaceRole();
  const trackImport = useCatalogueImportNotifications();
  const queryClient = useQueryClient();
  const invalidateExisting = useInvalidateWorkspaceQueries();
  const params = useSearchParams();
  const router = useRouter();
  const isProducts = initialTab === "products";
  const isMobile = useIsMobile();
  const mobileOpener = useRef<HTMLElement | null>(null);
  const productSearch = useRef<HTMLInputElement>(null);
  const tab = isProducts ? "products" : params.get("tab") === "review" ? "review" : "documents";
  const documentFilter = tab === "review" ? params.get("document") ?? "" : "";
  const documentId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(documentFilter) ? documentFilter : "";
  const [preferredLayout, setPreferredLayout] = useState<"table" | "grid" | null>(null);
  const layout = preferredLayout ?? "table";
  const [activeProductId, setActiveProductId] = useState<string | null>(() => {
    const productId = isProducts ? params.get("product") : null;
    return productId && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(productId) ? productId : null;
  });
  const [addingProduct, setAddingProduct] = useState(false);
  const [createdProductId, setCreatedProductId] = useState<string>();
  const [editProductId, setEditProductId] = useState<string | null>(null);
  const [editError, setEditError] = useState("");
  const editOpener = useRef<HTMLButtonElement | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("active");
  const [reviewStatus, setReviewStatus] = useState("pending_review");
  const [reviewSearch, setReviewSearch] = useState("");
  const [reviewCategory, setReviewCategory] = useState("");
  const [batchCategory, setBatchCategory] = useState("");
  const [sourceDocument, setSourceDocument] = useState<CatalogueJob | null>(null);
  const [reviewDocument, setReviewDocument] = useState<CatalogueJob | null>(null);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [reviewing, setReviewing] = useState<ReviewCandidate | null>(null);
  const importsScroll = useRef<HTMLDivElement>(null);
  const [deletingImport, setDeletingImport] = useState<CatalogueJob | null>(null);
  const deleteOpener = useRef<HTMLButtonElement>(null);
  const [deleteError, setDeleteError] = useState("");
  const [uploading, setUploading] = useState(initialUpload);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const metrics = useCatalogue<Metrics>("metrics", {}, tab !== "review");
  const products = useCatalogue<ProductPage>("products", { search, category, status: status === "all" ? "" : status, offset: String(offset) }, tab === "products");
  const jobs = useCatalogue<{ jobs: CatalogueJob[]; count: number }>("jobs", { offset: String(tab === "documents" ? offset : 0) }, !isProducts);
  const review = useCatalogue<{ candidates: ReviewCandidate[]; count: number }>("review",
    { document: documentId, status: reviewStatus, search: reviewSearch, category: reviewCategory, offset: String(offset) }, tab === "review");
  const selectedReviews = review.data?.candidates.filter(candidate => selected.includes(candidate.id)) ?? [];
  const eligibleIds = selectedReviews.filter(candidate => candidate.ready && candidate.fields.name && !hasSkuConflict(candidate))
    .map(candidate => candidate.id);
  const listedProduct = products.data?.products.find(product => product.id === activeProductId);
  const detailQuery = useCatalogue<ProductPage>("products", { productId: activeProductId ?? "" },
    isProducts && !!activeProductId && !products.isLoading);
  const activeProduct = detailQuery.data?.products.find(p => p.id === activeProductId) ?? listedProduct;
  const editData = useBootstrapQuery(isOwner && !!editProductId);
  const editableProduct = editData.data?.products.find(product => product.id === editProductId);
  const current = tab === "products" ? products : tab === "documents" ? jobs : review;
  const count = current.data?.count ?? 0;
  const matchingDocument = reviewDocument?.document_id === documentId ? reviewDocument
    : jobs.data?.jobs.find(job => job.document_id === documentId);
  const documentName = matchingDocument ? jobName(matchingDocument) : review.data?.candidates[0]?.documentName ?? "Selected document";

  useEffect(() => {
    if (isProducts) return;
    function resetOnHistoryNavigation() {
      setOffset(0);
      setSelected([]);
      setReviewStatus("pending_review");
      setMessage("");
      setActionError("");
    }
    window.addEventListener("popstate", resetOnHistoryNavigation);
    return () => window.removeEventListener("popstate", resetOnHistoryNavigation);
  }, [isProducts]);
  const migrationPending = /column products\.[a-z_]+ does not exist|catalogue_candidates.*schema cache|ingestion_jobs.*schema cache/i
    .test(current.error?.message ?? "");

  const showEmpty = !!metrics.data && metrics.data.total - metrics.data.draft - metrics.data.pending === 0;
  const filtered = !!search || !!category || status !== "active";

  function go(next: "documents" | "review", document?: CatalogueJob) {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    url.searchParams.delete("upload");
    if (document) url.searchParams.set("document", document.document_id);
    else url.searchParams.delete("document");
    if (url.href !== window.location.href) {
      router.push(url.pathname + url.search + url.hash, { scroll: false });
      importsScroll.current?.scrollTo({ top: 0 });
    }
    setOffset(0);
    setSelected([]);
    setActionError("");
    setMessage("");
    setReviewDocument(document ?? null);
    if (next !== tab || document) setReviewStatus("pending_review");
  }
  function closeDetails() {
    setActiveProductId(null);
    setEditProductId(null);
  }
  function clearFilters() {
    setCategory("");
    setSearch("");
    setStatus("active");
    setOffset(0);
  }
  function invalidate(refreshExisting = false) {
    void queryClient.invalidateQueries({ queryKey: ["product-catalogue"] });
    if (refreshExisting) void invalidateExisting();
  }
  async function act(payload: object, success: string, clearActive = false, onSuccess?: () => void) {
    setBusy(true);
    setMessage("");
    setActionError("");
    try {
      const result = await catalogueAction(payload) as { approved?: number; skipped?: number } | null;
      setSelected([]);
      if (clearActive) setActiveProductId(null);
      setMessage(result?.approved === 0 && !result.skipped ? "No unchanged ready products remain." : result?.skipped ? `${result.approved} approved. ${result.skipped} still require review.` : success);
      onSuccess?.();
      invalidate(true);
    } catch (failure) {
      setActionError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function openAddProduct(event: React.MouseEvent<HTMLButtonElement>) {
    editOpener.current = event.currentTarget;
    setEditError("");
    setCreatedProductId(undefined);
    setAddingProduct(true);
  }
  async function saveInlineProduct(payload: ProductFormPayload, files: File[]) {
    if ((!editProductId && !addingProduct) || busy) return;
    setBusy(true);
    setEditError("");
    try {
      const product = await saveProductEntry(payload, files, editProductId ?? createdProductId);
      if (addingProduct) {
        clearFilters();
        setAddingProduct(false);
        setCreatedProductId(undefined);
        setActiveProductId(product.id);
      } else {
        setEditProductId(null);
      }
      setMessage(addingProduct ? "Product added." : "Product updated.");
      invalidate(true);
    } catch (error) {
      if (error instanceof ProductPhotoUploadError) {
        if (addingProduct) setCreatedProductId(error.product.id);
      }
      setEditError(error instanceof Error ? error.message : "Couldn’t save the product.");
    } finally {
      setBusy(false);
    }
  }
  function changeProduct(product: CatalogueProduct) {
    const archiving = product.status === "active";
    // Archiving drops the product from the default "Active" list, so close its panel explicitly.
    const hidesFromList = status !== "all" && status !== (archiving ? "archived" : "active");
    void act(
      { id: product.id, action: archiving ? "archive" : "restore" },
      archiving ? "Product archived." : "Product restored.",
      product.id === activeProductId && hidesFromList,
    );
  }
  const openUpload = () => setUploading(true);
  async function deleteImport() {
    if (!deletingImport || busy) return;
    setBusy(true);
    setDeleteError("");
    setMessage("");
    setActionError("");
    try {
      const result = await catalogueAction({ action: "deleteImport", id: deletingImport.id }) as { cleanupPending: boolean };
      if (offset > 0 && jobs.data?.jobs.length === 1) setOffset(Math.max(0, offset - size));
      setDeletingImport(null);
      setMessage(result.cleanupPending ? "Import removed. Some source files could not be deleted from storage." : "Import deleted.");
      invalidate(true);
    } catch (failure) {
      setDeleteError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const hasFeedback = !!message || !!actionError || !!current.error;
  const feedbackBody = <>
    {message ? <p role="status" className={cn(card, "px-3.5 py-2.5 text-caption")}>{message}</p> : null}
    {actionError || current.error ? <InlineAlert tone="danger">
      <p>{actionError || (migrationPending ? "Catalogue setup is pending. Apply the database migration to load this view." : current.error?.message)}</p>
      {current.error && <Button type="button" variant="chip" size="chip" className="mt-2" onClick={() => void current.refetch()}>Reload list</Button>}
    </InlineAlert> : null}
  </>;
  const pagination = <Pagination
    label="Review pages" offset={offset} pageSize={size} total={count} disabled={busy}
    className="py-1"
    onPageChange={(next) => { setOffset(next); setSelected([]); }}
  />;
  const productPagination = <Pagination
    label="Product pages" offset={offset} pageSize={size} total={count} disabled={busy}
    className="border-t border-hairline px-4 py-2.5"
    onPageChange={setOffset}
    summary={<>Showing {offset + 1}–{Math.min(offset + size, count)} of {count} products</>}
  />;

  const tabClass = (active: boolean) => cn("-mb-px inline-flex h-10 items-center gap-2 border-b-2 px-0.5 text-label font-medium transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-focus-ring",
    active ? "border-[var(--accent-tan)] text-[var(--ink-primary)]" : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]");

  if (!isProducts) return (
    <section data-catalogue-scroll aria-labelledby="pdf-import-heading"
      className="flex vizora-workspace-height min-h-0 flex-col overflow-hidden bg-[var(--bg-page)] text-reading text-[var(--ink-dashboard)]">
      <header className={cn("grid shrink-0 gap-3 pt-(--vizora-page-top) pb-3", gutter)}>
        <Link href="/catalogue" aria-label="Back to saved catalogues" className="inline-flex w-fit items-center gap-1.5 text-caption font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
          <ArrowLeft size={14} aria-hidden="true" /> Catalogue
        </Link>
        <div className="vizora-page-heading">
          <div className="min-w-0">
            <h2 id="pdf-import-heading" className="text-h1 font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">{tab === "review" ? "Review queue" : "PDF imports"}</h2>
          </div>
          <button type="button" id="catalogue-upload" className={btnAccent} onClick={openUpload}>Upload PDF</button>
        </div>
      </header>
      <nav aria-label="PDF import views" className={cn("flex shrink-0 flex-wrap items-center gap-x-6 border-b border-[var(--border-rule)]", gutter)}>
        <button type="button" aria-current={tab === "documents" ? "page" : undefined} onClick={() => go("documents")} className={tabClass(tab === "documents")}>
          Uploaded documents
        </button>
        <button type="button" aria-current={tab === "review" ? "page" : undefined} onClick={() => go("review")} className={tabClass(tab === "review")}>
          Review queue
          {!!metrics.data?.pending && tab === "documents" && <span className={cn("rounded-full px-2 py-0.5 text-caption tabular-nums", tone.warn)}>{metrics.data.pending}</span>}
        </button>
        {tab === "review" && <Link href="/products" className="ml-auto inline-flex h-10 items-center gap-1.5 text-caption font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
          View products
        </Link>}
      </nav>
      <div ref={importsScroll} role="region" aria-label={tab === "documents" ? "Import list" : "Review results"} tabIndex={0}
        className={cn("grid min-h-0 flex-1 content-start gap-4 overflow-y-auto overscroll-contain py-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring", gutter)}>
        {feedbackBody}
        {current.isPaused && !current.data ? <p className="text-caption text-[var(--ink-secondary)]">This view has no offline data yet.</p> : current.isPending && <div role="status" className="grid gap-3">
          <span className="sr-only">Loading {tab === "review" ? "review queue" : "documents"}</span>
          {[0, 1, 2].map(index => <Skeleton key={index} className="h-24 rounded-panel bg-[var(--bg-chip)] motion-reduce:animate-none" />)}
        </div>}
        {tab === "documents" ? (
          <section aria-label="Uploaded documents" className="grid gap-3">
            {jobs.data?.count === 0 && <EmptyState compact title="Upload your first catalogue">
              <p>Choose a searchable or scanned PDF up to 20 MB.</p>
              <button type="button" className={cn(btnAccent, "mt-4")} onClick={openUpload}>Upload PDF</button>
            </EmptyState>}
            {!!jobs.data?.count && <>
              <p role="status" className="text-caption tabular-nums text-[var(--ink-muted)]">{jobs.data.count} {jobs.data.count === 1 ? "document" : "documents"}</p>
              <div className="grid gap-3 @container">
                {jobs.data.jobs.map(job => <DocumentDetails key={job.id} job={job} busy={busy}
                  approveBrowser={() => void act({ action: "approveBrowser", document: job.document_id }, "Ready products approved.")}
                  retry={() => void act({ action: "retry", id: job.id }, "Document queued for retry.", false, () => trackImport(job.id, jobName(job)))}
                  openReview={() => go("review", job)} openSource={() => setSourceDocument(job)}
                  requestDelete={isOwner ? (button) => { deleteOpener.current = button; setDeleteError(""); setDeletingImport(job); } : undefined} />)}
              </div>
            </>}
          </section>
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <OptionSelect wrapLabel label="Review status" className="w-full sm:w-52" value={reviewStatus} onValueChange={value => { setReviewStatus(value); setOffset(0); setSelected([]); }}
                options={[{ value: "pending_review", label: "Review required" }, { value: "ready", label: "Ready for approval" },
                  { value: "draft", label: "Draft" }, { value: "active", label: "Approved" }, { value: "rejected", label: "Rejected" }]} />
              <Input type="search" className={"sm:w-56"} aria-label="Search candidates" placeholder="Search name or SKU" value={reviewSearch}
                onChange={event => { setReviewSearch(event.target.value); setOffset(0); setSelected([]); }} />
              <OptionSelect wrapLabel label="Review category" className="w-full sm:w-52" value={reviewCategory || "all"}
                onValueChange={value => { setReviewCategory(value === "all" ? "" : value); setOffset(0); setSelected([]); }}
                options={[{ value: "all", label: "All categories" }, { value: "uncategorized", label: "Uncategorized" },
                  ...Object.keys(taxonomy).map(value => ({ value, label: value }))]} />
              {documentId && <button type="button" className={cn(btnSecondary, "max-w-full")} aria-label={`Clear document filter for ${documentName}`} onClick={() => go("review")}>
                <span className="truncate">{documentName}</span><X className="shrink-0" aria-hidden="true" />
              </button>}
              {selected.length > 0 && <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                <button type="button" className={btnSecondary} disabled={busy} onClick={() => void act({ action: "reject", ids: selected }, "Selected products rejected.")}>Reject selected</button>
                <button type="button" className={btnAccent} disabled={!eligibleIds.length || busy} onClick={() => void act({ action: "approve", ids: eligibleIds },
                  eligibleIds.length === selected.length ? "Selected products approved." :
                    `${eligibleIds.length} approved. ${selected.length - eligibleIds.length} still require review.`)}>Approve selected ({eligibleIds.length})</button>
                <OptionSelect wrapLabel label="Reassign category" value={batchCategory || "choose"}
                  onValueChange={value => setBatchCategory(value === "choose" ? "" : value)}
                  options={[{ value: "choose", label: "Reassign category" }, { value: "uncategorized", label: "Uncategorized" },
                    ...Object.keys(taxonomy).map(value => ({ value, label: value }))]} />
                <button type="button" className={btnSecondary} disabled={!batchCategory || busy} onClick={() => void act({ action: "batchCategory",
                  ids: selected, category: batchCategory === "uncategorized" ? null : batchCategory },
                  "Category updated. Confirm the revised reviews before approval.", false, () => setBatchCategory(""))}>Apply category</button>
              </div>}
            </div>
            {review.data && <p role="status" className="text-caption tabular-nums text-[var(--ink-muted)]">{review.data.count} {review.data.count === 1 ? "candidate" : "candidates"}</p>}
            {review.data && !review.data.candidates.length && <EmptyState compact title="No products in this queue"><p>{documentId ? "There are no products for this document and status." : "Extracted candidates appear here when a document is ready for review."}</p></EmptyState>}
            {review.data?.candidates.length ? <div className={cn(card, "divide-y divide-[var(--border-rule)] overflow-hidden")}>
              {review.data.candidates.map(candidate => {
                const ready = candidate.ready && !hasSkuConflict(candidate);
                return <article key={candidate.id} className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors duration-[120ms] motion-reduce:transition-none hover:bg-[var(--bg-row-selected)] sm:flex-nowrap">
                  {candidate.status !== "rejected" && candidate.status !== "active" && <Checkbox aria-label={`Select ${candidate.fields.name || candidate.fields.sku || "unnamed candidate"}`} checked={selected.includes(candidate.id)} disabled={busy}
                    onCheckedChange={checked => setSelected(previous => checked === true ? [...previous, candidate.id] : previous.filter(id => id !== candidate.id))} />}
                  <div className="size-14 shrink-0 overflow-hidden rounded-control bg-[var(--bg-avatar)]"><ProductImage url={candidate.thumbnailUrl ?? candidate.imageUrl} /></div>
                  <div className="min-w-0 flex-1 basis-32">
                    <p className="break-words text-caption font-semibold text-[var(--ink-primary)]">{candidate.fields.name || "Unnamed product"}</p>
                    <p className="mt-0.5 break-words text-caption text-[var(--ink-muted)]">{candidate.documentName} · Page {candidate.source_page}</p>
                    <p className="mt-1 break-words text-caption text-[var(--ink-secondary)]">
                      {candidate.fields.sku ? <span className="font-medium tabular-nums text-[var(--ink-dashboard)]">{candidate.fields.sku}</span> : <span>No SKU</span>}
                      <span> · {[candidate.fields.category, candidate.fields.subcategory].filter(Boolean).join(" / ") || "Uncategorized"}</span>
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {candidate.status === "pending_review" && <Badge size="compact" variant={ready ? "success" : "warning"}>{ready ? "Ready for approval" : "Review required"}</Badge>}
                      {candidate.original.classification && <Badge size="compact" variant="outline">{candidate.original.classification.replaceAll("_", " ")}</Badge>}
                      {candidate.duplicates.length > 0 && <Badge size="compact" variant="warning">Possible duplicate</Badge>}
                    </div>
                    {candidate.decision && <p className="mt-1 text-caption text-[var(--ink-muted)]">{statusLabel(candidate.decision)}</p>}
                  </div>
                  <button type="button" className={btnChip} disabled={busy} onClick={() => setReviewing(candidate)}>{candidate.status === "rejected" || candidate.status === "active" ? "View evidence" : "Review"}</button>
                </article>;
              })}
            </div> : null}
          </div>
        )}
        {pagination}
      </div>
      {sourceDocument && <Dialog open onOpenChange={open => { if (!open) setSourceDocument(null); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
          <DialogTitle>{jobName(sourceDocument)}</DialogTitle>
          <DialogDescription>Inspect the uploaded source pages.</DialogDescription>
          <SourcePagePreview documentId={sourceDocument.document_id} pageCount={sourceDocument.catalog_documents.page_count ?? 1} />
        </DialogContent>
      </Dialog>}
      <ConfirmDialog
        open={Boolean(deletingImport)}
        title="Delete PDF import?"
        description={deletingImport ? jobName(deletingImport) : ""}
        confirmLabel="Delete import"
        busy={busy}
        error={deleteError}
        onCancel={() => setDeletingImport(null)}
        onConfirm={() => void deleteImport()}
        restoreFocus={() => {
          if (deleteOpener.current?.isConnected && !deleteOpener.current.disabled) deleteOpener.current.focus();
          else document.getElementById("catalogue-upload")?.focus();
        }}
      >
        <p className="text-detail text-body">This permanently removes the PDF and its review entries. Products already added to your library stay there.</p>
      </ConfirmDialog>
      {uploading && <UploadDialog onClose={() => setUploading(false)} onQueued={(jobId, fileName) => { trackImport(jobId, fileName); go("documents"); invalidate(); }} />}
      {reviewing && <ReviewDialog candidate={reviewing}
        mergeCandidates={review.data?.candidates.filter(candidate => candidate.id !== reviewing.id &&
          candidate.document_id === reviewing.document_id && selected.includes(candidate.id)) ?? []}
        onClose={() => setReviewing(null)} onChange={notice => { setSelected([]); if (notice) setMessage(notice); invalidate(true); }} />}
    </section>
  );

  const detail = activeProduct ? <ProductDetails key={activeProduct.id} product={activeProduct} selectRelated={setActiveProductId} close={isMobile ? undefined : closeDetails}
    busy={busy} onStatusChange={isOwner ? () => changeProduct(activeProduct) : undefined}
    openingEditor={editProductId === activeProduct.id && editData.isFetching && !editableProduct}
    onEdit={isOwner ? event => {
      editOpener.current = event.currentTarget;
      setEditError("");
      setEditProductId(activeProduct.id);
      if (editData.isError || (editData.data && !editData.data.products.some(product => product.id === activeProduct.id))) {
        void editData.refetch();
      }
    } : undefined}
    editUnavailable={editProductId === activeProduct.id && !editData.isFetching && !editableProduct} /> : null;

  return <div
    className="flex vizora-workspace-height min-h-0 flex-col overflow-hidden bg-[var(--bg-page)] text-reading text-[var(--ink-dashboard)]">
    <header className={cn("vizora-page-heading shrink-0 py-(--vizora-page-top)", gutter)}>
      <div>
        <h2 className="text-h1 font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">Products</h2>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {isOwner && !showEmpty && <button type="button" className={btnSecondary} onClick={openAddProduct}>Add product</button>}
        <Link href="/catalogue?tab=documents" className={btnAccent}>PDF imports</Link>
      </div>
    </header>
    {hasFeedback && <div className={cn("grid shrink-0 gap-2 pb-3", gutter)}>{feedbackBody}</div>}
    <div className="min-h-0 flex-1 overflow-y-auto">
      {showEmpty ? <EmptyProducts onAdd={isOwner ? openAddProduct : undefined} /> : <div className="@container vizora-page-gutter min-w-0 pb-9">
        <section aria-label="Product list" className="overflow-hidden vizora-panel">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-rule)] px-4 py-2.5">
            <div className="grid w-full min-w-0 grid-cols-1 @[22rem]:grid-cols-[minmax(0,1fr)_auto] gap-2 @3xl:w-auto @3xl:grid-cols-[13rem_10rem]">
              <OptionSelect wrapLabel label="Product category" value={category || "all"}
                options={[{ value: "all", label: "All categories" }, ...(products.data?.categories ?? []).map(item => ({ value: item.id, label: item.name }))]}
                onValueChange={value => { setCategory(value === "all" ? "" : value); setOffset(0); }} />
              <OptionSelect wrapLabel label="Product status" value={status}
                options={[{ value: "active", label: "Active" }, { value: "archived", label: "Archived" }, { value: "all", label: "All products" }]}
                onValueChange={value => {
                  if (value === "active" || value === "archived" || value === "all") { setStatus(value); setOffset(0); }
                }} />
            </div>
            <div className="flex w-full min-w-0 items-center gap-2 @3xl:w-auto">
              <Input ref={productSearch} type="search" aria-label="Search products" maxLength={120} value={search} placeholder="Search SKU or product"
                onChange={event => { setSearch(event.target.value); setOffset(0); }}
                className="min-w-0 @3xl:w-60" />
              <div role="group" aria-label="Product view" className="flex shrink-0 gap-0.5">
                {([["table", "List view", List], ["grid", "Grid view", Grid2X2]] as const).map(([value, label, Icon]) =>
                  <button key={value} type="button" aria-label={label} aria-pressed={layout === value} onClick={() => setPreferredLayout(value)}
                    className={cn("inline-flex size-(--vizora-touch-size) shrink-0 items-center justify-center rounded-control transition-colors duration-150 motion-reduce:transition-none hover:bg-[var(--bg-chip)] hover:text-[var(--ink-primary)]",
                      layout === value ? "bg-[var(--bg-chip)] text-[var(--ink-primary)]" : "text-[var(--ink-secondary)]")}>
                    <Icon size={16} aria-hidden="true" />
                  </button>)}
              </div>
            </div>
          </div>
          <p className="sr-only" aria-live="polite">{count} {count === 1 ? "product" : "products"}</p>
          {products.data && products.data.products.length === 0 && <div className="p-4">
            <EmptyState compact title={filtered ? "No matching products" : "No active products yet"}>
              <p>{filtered ? "Change your search or filters to see more results." : "Add a product or choose another status."}</p>
              {filtered && <button type="button" className={cn(btnSecondary, "mt-4")} onClick={clearFilters}>Clear filters</button>}
            </EmptyState>
          </div>}
          {products.data?.products.length ? <ProductResults products={products.data.products} layout={layout}
            activeId={activeProduct?.id} select={id => {
              if (isMobile && document.activeElement instanceof HTMLElement) mobileOpener.current = document.activeElement;
              setActiveProductId(currentId => currentId === id ? null : id);
            }} /> : null}
          {current.isPaused && !current.data ? <p className="p-4 text-caption text-[var(--ink-secondary)]">This view has no offline data yet.</p> : current.isPending && <div role="status" className={cn("grid gap-3 p-4", layout === "grid" && "grid-cols-2")}>
            <span className="sr-only">Loading products</span>
            {[0, 1, 2, 3].map(index => <Skeleton key={index} className={cn("bg-[var(--bg-chip)] motion-reduce:animate-none", layout === "grid" ? "aspect-square" : "h-[60px]")} />)}
          </div>}
          {productPagination}
        </section>
      </div>}
    </div>
    <Sheet open={Boolean(detail)} onOpenChange={open => {
      if (!open) closeDetails();
    }}>
      <SheetContent side="right"
        className="flex h-dvh w-full max-w-none flex-col gap-0 border-0 bg-[var(--bg-page)] p-0 text-[var(--ink-dashboard)] min-[481px]:w-[min(var(--vizora-detail-drawer-max),90vw)] sm:max-w-none"
        overlayClassName="bg-[rgba(17,17,17,0.28)]"
        closeClassName="hidden"
        onCloseAutoFocus={event => {
          event.preventDefault();
          const opener = mobileOpener.current;
          if (opener?.isConnected && opener !== document.body) opener.focus();
          else productSearch.current?.focus();
        }}>
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-rule)] bg-[var(--bg-page)] p-3">
          <button type="button" className={btnSecondary} onClick={closeDetails}>
            <ArrowLeft aria-hidden="true" /> Back to products
          </button>
          <SheetTitle className="sr-only">Product details</SheetTitle>
          <SheetDescription className="sr-only">{activeProduct?.name ?? "Product details"}</SheetDescription>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-(--vizora-safe-bottom)">
          {detail}
        </div>
      </SheetContent>
    </Sheet>
    {isOwner && (addingProduct || (editableProduct && activeProduct?.id === editableProduct.id)) && <ProductFormDialog
      key={addingProduct ? "new" : editableProduct?.id} open product={addingProduct ? null : editableProduct ?? null}
      categories={editData.data?.categories ?? products.data?.categories.filter(item => !item.id.startsWith("rail:")) ?? []}
      busy={busy} error={editError} onSubmit={saveInlineProduct}
      onOpenChange={open => {
        if (open) return;
        if (createdProductId) invalidate(true);
        setAddingProduct(false);
        setCreatedProductId(undefined);
        setEditProductId(null);
      }}
      onCloseAutoFocus={event => {
        event.preventDefault();
        editOpener.current?.focus();
      }}
    />}
  </div>;
}

function jobName(job: CatalogueJob) {
  return job.catalog_documents.hints.catalogueName || job.catalog_documents.name;
}

function DocumentDetails({ job, busy, approveBrowser, retry, openReview, openSource, requestDelete }: {
  job: CatalogueJob; busy: boolean; approveBrowser: () => void; retry: () => void; openReview: () => void; openSource: () => void; requestDelete?: (button: HTMLButtonElement) => void;
}) {
  const [processingHere, setProcessingHere] = useState(false);
  const [message, setMessage] = useState("");
  async function recover() {
    setProcessingHere(true);
    try {
      const { importCatalogue } = await import("@/lib/catalogue/client/engine");
      await importCatalogue({ resume: job.id }, new AbortController().signal,
        (percent, label) => setMessage(label + " · " + percent + "% · Keep this tab open."));
      setMessage("Checking the document status…");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not process the saved PDF.");
    } finally {
      setProcessingHere(false);
    }
  }
  const document = job.catalog_documents;
  const found = document.catalogue_candidates?.[0]?.count;
  const emptyImport = job.status === "completed" && found === 0;
  const working = job.status === "queued" || job.status === "processing";
  const customName = !!document.hints.catalogueName && document.hints.catalogueName !== document.name;
  const fileSize = document.file_size >= 1024 ** 2
    ? `${(document.file_size / 1024 ** 2).toFixed(1)} MB`
    : `${Math.max(1, Math.round(document.file_size / 1024))} KB`;
  const status = {
    queued: { label: processingHere ? "Processing in browser" : "Queued", className: tone.neutral, detail: message || "Your PDF is saved and waiting for a server worker." },
    processing: { label: "Processing", className: tone.info, detail: null },
    review_required: { label: "Ready for review", className: tone.warn, detail: job.error_message },
    completed: { label: emptyImport ? "No products found" : "Completed", className: emptyImport ? tone.warn : tone.won, detail: job.error_message },
    failed: { label: "Failed", className: tone.lost, detail: job.error_message || "Extraction failed." },
  } as const;
  const state = status[job.status];
  return <article className={cn(card, "grid gap-3 p-4 @2xl:grid-cols-[minmax(0,1fr)_auto] @2xl:items-center @2xl:gap-x-5")}>
    <div className="flex min-w-0 items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-control bg-[var(--bg-avatar)] text-[var(--ink-secondary)]"><FileText size={18} aria-hidden="true" /></span>
      <div className="min-w-0">
        <h3 className="break-words text-caption font-semibold leading-5 text-[var(--ink-primary)]">{jobName(job)}</h3>
        <p className="mt-0.5 break-words text-caption leading-5 text-[var(--ink-muted)]">
          {customName && <span>{document.name} · </span>}{fileSize}{document.page_count ? ` · ${document.page_count} pages` : ""}
          {" · "}<time dateTime={document.created_at}>{date(document.created_at)}</time>
        </p>
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2 @2xl:justify-end">
      <Badge size="compact" className={cn("border-transparent", state.className)}>{state.label}</Badge>
      {process.env.NEXT_PUBLIC_CATALOGUE_BROWSER === "1" && job.status === "queued" &&
        <button type="button" className={btnChip} disabled={busy || processingHere} onClick={() => void recover()}>Process in this browser</button>}
      {!working && found !== undefined && <span className="text-caption tabular-nums text-[var(--ink-muted)]">{found} {found === 1 ? "product" : "products"} found</span>}
      {(job.status === "failed" || emptyImport) && <button type="button" className={btnChip} disabled={busy} onClick={retry}>Retry</button>}
      {!working && !!document.page_count && <button type="button" className={btnChip} onClick={openSource}>Browse source</button>}
      {process.env.NEXT_PUBLIC_CATALOGUE_BROWSER === "1" && job.status === "review_required" && !!job.extraction_report?.ready &&
        <button type="button" className={btnChip} disabled={busy} onClick={approveBrowser}>Approve ready products ({job.extraction_report.ready})</button>}
      {job.status === "review_required" && <button type="button" className={btnChip} onClick={openReview}>Review products</button>}
      {!working && requestDelete && <button type="button" className={cn(iconBtn, "hover:text-[var(--status-lost-ink)]")} disabled={busy}
        aria-label={`Delete import ${jobName(job)}`} title="Delete import" onClick={(event) => requestDelete(event.currentTarget)}><Trash2 aria-hidden="true" /></button>}
    </div>
    {job.status === "processing" && <div className="col-span-full flex items-center gap-3">
      <progress className="h-1.5 min-w-0 flex-1 accent-[var(--accent-tan)]" aria-label={`Extraction progress for ${jobName(job)}`} max={100} value={job.progress} />
      <span className="text-caption tabular-nums text-[var(--ink-muted)]">{job.progress}%</span>
    </div>}
    {job.extraction_report && <details className="col-span-full min-w-0 text-detail">
      <summary className="cursor-pointer">Extraction report · {job.extraction_report.pagesAnalysed}/{job.extraction_report.pagesProcessed} pages analysed · {job.extraction_report.uncertain} uncertain regions</summary>
      <p>{job.extraction_report.products} entries including variants · {job.extraction_report.variants} variant regions · {job.extraction_report.duplicates} repeats · {job.extraction_report.decorative} decorative regions</p>
      <p>Missing information · {job.extraction_report.missingSkus} codes · {job.extraction_report.missingImages} images · {job.extraction_report.missingAttributes} specifications · {job.extraction_report.rejectedFields} unverified fields</p>
      <p>Pages to review · {job.extraction_report.reviewPages.join(", ") || "None"}</p>
      <p>Failed pages · {job.extraction_report.failedPages.join(", ") || "None"}</p>
    </details>}
    {!!job.extraction_issues?.length && <details className="col-span-full text-caption text-[var(--ink-secondary)]">
      <summary className="cursor-pointer">Extraction issues ({job.extraction_issues.length})</summary>
      <ul className="mt-1 list-disc pl-4">{job.extraction_issues.map((issue, index) => <li key={index}>
        Page {issue.page}{issue.ordinal !== undefined ? ` · Candidate ${issue.ordinal + 1}` : ""} · {statusLabel(issue.step)}{issue.reason ? ` · ${issue.reason}` : ""}
      </li>)}</ul>
    </details>}
    {state.detail && <p className={cn("col-span-full border-t border-[var(--border-rule)] pt-2 text-caption leading-5",
      job.status === "failed" ? "text-[var(--status-lost-ink)]" : "text-[var(--ink-secondary)]")}>{state.detail}</p>}
  </article>;
}

function EmptyProducts({ onAdd }: { onAdd?: React.MouseEventHandler<HTMLButtonElement> }) {
  return <EmptyState
    className="mx-(--vizora-page-gutter) min-h-80"
    icon={<Boxes aria-hidden="true" size={22} />}
    title="No products yet"
    description="Add a product manually or import products from a PDF."
    action={<>
      {onAdd && <Button variant="warm" size="compact" type="button" onClick={onAdd}>Add product</Button>}
      <Button variant="outline" size="compact" asChild><Link href="/catalogue?tab=documents">Import from PDF</Link></Button>
    </>}
  />;
}

function ProductImage({ url, cover = false, alt = "" }: { url?: string | null; cover?: boolean; alt?: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return url && url !== failedUrl
    ? <img src={url} alt={alt} loading="lazy" className={cn("h-full w-full", cover ? "object-cover" : "object-contain")} onError={() => setFailedUrl(url)} />
    : <span className="grid h-full w-full place-items-center bg-[var(--bg-avatar)] text-[var(--ink-muted)]"><ImageIcon size={20} aria-hidden="true" /></span>;
}

function ProductResults({ products, layout, activeId, select }: {
  products: CatalogueProduct[]; layout: "table" | "grid"; activeId?: string; select: (id: string) => void;
}) {
  if (layout === "grid") {
    return <ul className="grid grid-cols-1 gap-(--vizora-grid-gap) p-4 @md:grid-cols-2 @3xl:grid-cols-3">
      {products.map(product => {
        const active = activeId === product.id;
        const finish = product.finish_color || product.catalogue_attributes.colour;
        return <li key={product.id} className="min-w-0">
          <Card interactive asChild className="shadow-none">
            <button type="button" aria-label={product.name} aria-expanded={active}
              aria-controls={active ? "catalogue-product-details" : undefined} onClick={() => select(product.id)}
              className="group flex h-full w-full flex-col overflow-hidden">
              <span className="relative block aspect-[4/3] w-full shrink-0 bg-[var(--bg-avatar)]">
                <span className="absolute inset-0"><ProductImage url={product.assets[0]?.url} /></span>
                {product.status === "archived" && <Badge size="compact" className="absolute top-2 left-2">Archived</Badge>}
              </span>
              <span className="grid flex-1 content-start gap-1 p-3 @lg:p-4">
                {rateSummary(product) && <span className="text-detail font-medium tabular-nums">{rateSummary(product)}</span>}
                {product.category && <span className="block truncate text-caption text-[var(--ink-muted)]">{product.category}</span>}
                <span className="line-clamp-2 break-words text-detail font-semibold text-[var(--ink-primary)] group-hover:underline">{product.name}</span>
                <span className="block truncate text-caption text-[var(--ink-secondary)]">{[product.sku, finish].filter(Boolean).join(" · ")}</span>
              </span>
            </button>
          </Card>
        </li>;
      })}
    </ul>;
  }

  const cell = "border-b border-[var(--border-rule)] px-(--vizora-table-cell-inline) py-(--vizora-table-cell-block) align-middle text-detail text-[var(--ink-dashboard)]";
  return <Table stackOnTouch aria-label="Catalogue products" className="border-collapse text-left">
      <thead role="rowgroup">
        <tr role="row">{["Product", "SKU", "Category", "Finish", "Unit Price", "Availability"].map(heading =>
          <th role="columnheader" key={heading} scope="col" className="border-b border-[var(--border-rule)] bg-[var(--bg-chip)] px-3.5 py-[9px] text-caption font-semibold whitespace-nowrap text-[var(--ink-muted)] select-none">{heading}</th>)}
        </tr>
      </thead>
      <tbody role="rowgroup">{products.map(product => {
        const active = activeId === product.id;
        const attributes = product.catalogue_attributes;
        const colour = readProductColour(attributes);
        const finish = product.finish_color || colour.name;
        const price = rateSummary(product) || formatPrice(attributes.price, attributes.currency, attributes.pricingUnit);
        const state = availability[product.status] ?? { label: statusLabel(product.status), className: availability.archived.className };
        return <tr role="row" key={product.id}
          onClick={event => { if (!(event.target as HTMLElement).closest("button,a")) select(product.id); }}
          className={cn("cursor-pointer transition-colors duration-[120ms] motion-reduce:transition-none hover:bg-[var(--bg-row-selected)] [&:last-child>td]:border-b-0 [&:last-child>th]:border-b-0",
            active && "bg-[var(--bg-row-selected)]")}>
          <th role="rowheader" scope="row" className={cn(cell, "font-normal")}>
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="size-[38px] shrink-0 overflow-hidden rounded-control bg-[var(--bg-avatar)]">
                <ProductImage url={product.assets[0]?.url} />
              </span>
              <div className="min-w-0">
                <button type="button" aria-expanded={active} aria-controls={active ? "catalogue-product-details" : undefined} onClick={() => select(product.id)}
                  className="block text-left font-semibold break-words text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-focus-ring">{product.name}</button>
                {product.brand && <span className="block text-caption text-[var(--ink-muted)]">{product.brand}</span>}
              </div>
            </div>
          </th>
          <TableCell label="SKU" className={cn(cell, "text-[var(--ink-secondary)] tabular-nums")}>{product.sku ?? "—"}</TableCell>
          <TableCell label="Category" className={cell}>{product.category || "—"}</TableCell>
          <TableCell label="Finish" className={cell}>{finish
            ? <span className="inline-flex items-center gap-1.5 text-caption text-[var(--ink-dashboard)]">
                {colour.hex && <span aria-hidden="true" className="size-3 shrink-0 rounded-full border border-[rgba(17,17,17,0.14)]" style={{ backgroundColor: colour.hex }} />}
                {finish}
              </span>
            : <span className="text-[var(--ink-muted)]">—</span>}</TableCell>
          <TableCell label="Unit price" className={cn(cell, "font-semibold tabular-nums")}>{price || <span className="font-normal text-[var(--ink-muted)]">—</span>}</TableCell>
          <TableCell label="Availability" className={cell}>{product.status === "active" ? state.label : <Badge size="compact" className={cn("border-transparent", state.className)}>{state.label}</Badge>}</TableCell>
        </tr>;
      })}</tbody>
    </Table>;
}

const assetLabels = {
  photograph: "Product photo",
  material_sample: "Material sample",
  seamless_texture: "Texture",
  technical: "Technical image",
} as const;

export function ProductDetails({ product, selectRelated, close, busy, onStatusChange, onEdit, openingEditor, editUnavailable }: {
  product: CatalogueProduct;
  selectRelated: (id: string) => void;
  close?: () => void;
  busy: boolean;
  onStatusChange?: () => void;
  onEdit?: React.MouseEventHandler<HTMLButtonElement>;
  openingEditor: boolean;
  editUnavailable: boolean;
}) {
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const images = product.assets.filter(asset => asset.url && asset.asset_type !== "seamless_texture");
  const activeImage = images.find(asset => asset.id === selectedImageId) ?? images[0];
  const attributes = product.catalogue_attributes;
  const colour = readProductColour(attributes);
  const groups = [
    { name: "Material & finish", fields: [
      ["Material", product.material_type], ["Finish", product.finish_color],
      ["Colour", colour.name || colour.hex], ["Texture", attributes.texture],
      ["Pattern", attributes.pattern], ["Surface appearance", attributes.appearance],
    ] },
    { name: "Dimensions", fields: [
      ["Overall dimensions", attributes.dimensions], ["Thickness", attributes.thickness],
      ["Length", attributes.length], ["Width", attributes.width], ["Height", attributes.height], ["Unit", attributes.unit],
    ] },
    { name: "Pricing", fields: [["Price", attributes.price], ["Currency", attributes.currency], ["Pricing unit", attributes.pricingUnit]] },
    { name: "Product information", fields: [
      ["Brand", product.brand], ["Manufacturer", product.manufacturer],
      ["Collection", product.collection], ["Model", attributes.model],
      ["Product type", attributes.productType], ["Updated", date(product.updated_at)],
    ] },
  ];

  return <aside id="catalogue-product-details" aria-label="Product details" className="@container grid min-w-0 content-start gap-(--vizora-section-gap) bg-[var(--bg-page)] p-(--vizora-dialog-padding) text-reading text-[var(--ink-dashboard)]">
    <header className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-caption font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">Product preview</p>
        <p className="mt-0.5 truncate text-caption text-[var(--ink-secondary)]">{[product.category, attributes.subcategory].filter(Boolean).join(" / ") || "Product catalogue"}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {onEdit && <button type="button" className={btnSecondary} onClick={onEdit} disabled={busy || openingEditor}>
          {openingEditor ? "Opening…" : <><Pencil aria-hidden="true" /> Edit</>}
        </button>}
        {close && <button type="button" className={cn(btnSecondary, "w-[34px] px-0")} aria-label="Close product details" onClick={close}><X aria-hidden="true" /></button>}
      </div>
    </header>
    {editUnavailable && <p role="alert" className="-mt-3 text-caption text-[var(--status-lost-ink)]">Couldn’t load the product editor. Try again.</p>}

    {([["Main product", product.parentProduct ? [product.parentProduct] : []],
      ["Spare parts", product.spareParts ?? []]] as const).map(([title, parts]) => parts.length > 0 &&
      <section key={title} className={cn(card, "grid gap-2 p-4")}>
        <h3 className="font-semibold">{title}</h3>
        {parts.map(part => <button type="button" key={part.id} className={cn(btnSecondary,"min-h-11 h-auto whitespace-normal break-words text-left")}
          onClick={()=>selectRelated(part.id)}>{[part.sku,part.name].filter((v,i,a)=>v && a.indexOf(v)===i).join(" · ")}</button>)}
      </section>)}
    {activeImage && <section aria-label="Product images" className="grid gap-3">
      <a href={activeImage.url ?? undefined} target="_blank" rel="noreferrer" aria-label="Open full resolution image" className="relative block w-full cursor-zoom-in aspect-[4/3] max-h-[min(56vh,34rem)] overflow-hidden rounded-[16px] border border-[var(--border-card)] bg-[var(--bg-avatar)] shadow-[0_12px_32px_rgba(17,17,17,0.06)]">
        <div className="absolute inset-0"><ProductImage url={activeImage.url} alt={`${product.name} · ${activeImage.asset_metadata.origin === "source_page_fallback" ? "Catalogue source page" : assetLabels[activeImage.asset_type]}`} /></div>
        {product.status === "archived" && <Badge size="compact" className="absolute left-3 top-3">Archived</Badge>}
      </a>
      {activeImage.asset_metadata.origin === "source_page_fallback" && <p className="text-caption text-[var(--ink-muted)]">Catalogue source page</p>}
      {images.length > 1 && <div role="group" aria-label="Choose product image" className="flex gap-2 overflow-x-auto p-1">
        {images.map((asset, index) => <button key={asset.id} type="button" aria-pressed={asset.id === activeImage.id}
          aria-label={`${assetLabels[asset.asset_type]} ${index + 1}`} onClick={() => setSelectedImageId(asset.id)}
          className={cn("size-14 shrink-0 overflow-hidden rounded-lg border bg-[var(--bg-avatar)] focus-visible:outline-2 focus-visible:outline-focus-ring",
            asset.id === activeImage.id ? "border-[var(--accent-tan)] ring-1 ring-[var(--accent-tan)]" : "border-[var(--border-card)] hover:border-[var(--border-input)]")}>
          <ProductImage url={asset.url} />
        </button>)}
      </div>}
    </section>}

    <section className={cn(card, "grid gap-3 p-4 shadow-[0_4px_16px_rgba(17,17,17,0.03)]")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="break-words text-h3 font-semibold leading-tight tracking-[-0.025em] text-[var(--ink-primary)] @lg:text-h2">{product.name}</h2>
          <p className="mt-1 break-all text-caption tabular-nums text-[var(--ink-secondary)]">{product.sku ? `SKU ${product.sku}` : "No supplier SKU"}</p>
        </div>
        <Badge className={cn("shrink-0 border-transparent", (availability[product.status] ?? availability.archived).className)}>
          {(availability[product.status] ?? { label: statusLabel(product.status) }).label}
        </Badge>
      </div>
      {product.description && <p className="whitespace-pre-wrap break-words border-t border-[var(--border-rule)] pt-3 text-reading text-[var(--ink-secondary)]">{product.description}</p>}
      {(product.brand || product.manufacturer || attributes.price) && <dl className="grid grid-cols-2 gap-3 border-t border-[var(--border-rule)] pt-3">
        {product.brand && <div className="min-w-0"><dt className="text-caption text-[var(--ink-muted)]">Brand</dt><dd className="mt-0.5 break-words text-caption font-medium text-[var(--ink-primary)]">{product.brand}</dd></div>}
        {product.manufacturer && <div className="min-w-0"><dt className="text-caption text-[var(--ink-muted)]">Manufacturer</dt><dd className="mt-0.5 break-words text-caption font-medium text-[var(--ink-primary)]">{product.manufacturer}</dd></div>}
        {attributes.price && <div className="min-w-0"><dt className="text-caption text-[var(--ink-muted)]">Price</dt><dd className="mt-0.5 break-words text-caption font-semibold text-[var(--ink-primary)]">{formatPrice(attributes.price, attributes.currency, attributes.pricingUnit)}</dd></div>}
      </dl>}
    </section>

    {product.variants.length > 0 && <section className="grid gap-2">
      <h3 className={sectionLabel}>Variants</h3>
      <ul className="divide-y divide-[var(--border-rule)] overflow-hidden rounded-[12px] border border-[var(--border-card)] bg-[var(--bg-surface)]">
        {product.variants.map(variant => <li key={variant.id} className="grid gap-1 break-words px-3.5 py-3 text-caption text-[var(--ink-primary)]">
          <span>{variant.label}</span>
          {variant.sku && <span className="text-caption tabular-nums text-[var(--ink-muted)]">{variant.sku}</span>}
        </li>)}
      </ul>
    </section>}
    <div className={cn(card, "divide-y divide-[var(--border-rule)] overflow-hidden shadow-[0_4px_16px_rgba(17,17,17,0.03)]")}>
      {groups.map(group => {
        const fields = group.fields.filter(([, value]) => Boolean(value?.trim()));
        if (!fields.length) return null;
        return <section key={group.name} className="grid gap-3.5 p-4">
          <h3 className={sectionLabel}>{group.name}</h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
            {fields.map(([label, value]) => <div key={label} className="min-w-0">
              <dt className="text-caption text-[var(--ink-muted)]">{label}</dt>
              <dd className="mt-1 flex items-center gap-2 break-words text-caption font-medium text-[var(--ink-primary)]">
                {label === "Colour" && colour.hex && <span role="img" title={colour.hex} aria-label={`Colour swatch ${colour.hex}`}
                  className="size-5 shrink-0 rounded-sm border border-[var(--border-card)]" style={{ backgroundColor: colour.hex }} />}
                <span className="min-w-0">{value}</span>
              </dd>
            </div>)}
          </dl>
        </section>;
      })}
    </div>

    {attributes.specifications && <details className={cn(card, "group overflow-hidden")}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-caption font-semibold text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-focus-ring [&::-webkit-details-marker]:hidden">
        Specifications <ChevronRight size={16} aria-hidden="true" className="text-[var(--ink-muted)] group-open:rotate-90" />
      </summary>
      <p className="whitespace-pre-wrap break-words border-t border-[var(--border-rule)] p-4 text-reading text-[var(--ink-secondary)]">{attributes.specifications}</p>
    </details>}

    {onStatusChange && <div className="flex justify-end border-t border-[var(--border-rule)] pt-4">
      <button type="button" className={btnSecondary} disabled={busy} onClick={onStatusChange}>
        {busy ? "Working…" : product.status === "active" ? "Archive product" : "Restore product"}
      </button>
    </div>}
  </aside>;
}