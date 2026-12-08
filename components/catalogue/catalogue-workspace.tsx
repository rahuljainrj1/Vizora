"use client";

/* eslint-disable @next/next/no-img-element -- Existing product images use private signed URLs. */

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Boxes, ChevronRight, ClipboardCheck, FileText, Grid2X2, ImageIcon, List, Pencil, Plus, Trash2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OptionSelect } from "@/components/ui/option-select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
  "--status-sent-bg": "#f5eee2",
  "--status-sent-ink": "#8a6d3b",
  "--status-lost-bg": "#fde8e8",
  "--status-lost-ink": "#b04a4a",
  "--status-info-bg": "#eaeff8",
  "--status-info-ink": "#4a5f8a",
} as CSSProperties;

const btnBase = "inline-flex h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[30px] px-3.5 text-[12.5px] font-medium transition-[background-color,border-color] duration-150 motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5";
const btnAccent = `${btnBase} bg-[var(--accent-tan)] text-white hover:bg-[var(--accent-tan-hover)]`;
const btnSecondary = `${btnBase} border border-[var(--border-input)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-chip)]`;
const btnChip = "inline-flex h-7 items-center gap-1.5 rounded-lg border border-[var(--border-card)] bg-[var(--bg-action-chip)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--border-input)] hover:bg-[var(--bg-chip)] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5";
const iconBtn = "inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-chip)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-focus-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4";
const fieldPill = "h-[30px] rounded-[20px] border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-tan)]";
const chip = "inline-flex items-center rounded-3xl px-[9px] py-0.5 text-[11px] font-semibold whitespace-nowrap";
const sectionLabel = "text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]";
const card = "rounded-[14px] border border-[var(--border-card)] bg-[var(--bg-surface)]";
const gutter = "px-6 max-[820px]:px-3.5";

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

function FilterPill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={active} onClick={onClick}
    className={cn("rounded-[20px] border px-[11px] py-1 text-xs transition-colors duration-150 motion-reduce:transition-none",
      active ? "border-[var(--ink-primary)] bg-[var(--ink-primary)] text-white"
        : "border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-input)] hover:text-[var(--ink-primary)]")}>{children}</button>;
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

export function CatalogueWorkspace({ initialTab }: { initialTab: "products" | "documents" | "review" }) {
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
  const [deleteError, setDeleteError] = useState("");
  const [uploading, setUploading] = useState(false);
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
    isProducts && !!activeProductId && !listedProduct && !products.isLoading);
  const activeProduct = listedProduct ?? detailQuery.data?.products[0];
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
      setMessage(result?.skipped ? `${result.approved} approved. ${result.skipped} still require review.` : success);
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
    {message ? <p role="status" className={cn(card, "px-3.5 py-2.5 text-[13px]")}>{message}</p> : null}
    {actionError || current.error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#f0c8c8] bg-[var(--status-lost-bg)] px-3.5 py-2.5 text-[13px] text-[var(--status-lost-ink)]">
      <p>{actionError || (migrationPending ? "Catalogue setup is pending. Apply the database migration to load this view." : current.error?.message)}</p>
      {current.error && <button type="button" className={btnChip} onClick={() => void current.refetch()}>Reload list</button>}
    </div> : null}
  </>;
  const pagination = count > size || offset > 0 ? <div className="flex flex-wrap items-center justify-end gap-2 py-1 text-xs text-[var(--ink-muted)]">
    <button type="button" className={btnChip} disabled={!offset || busy} onClick={() => { setOffset(Math.max(0, offset - size)); setSelected([]); }}>Previous</button>
    <span>Page {Math.floor(offset / size) + 1}</span>
    <button type="button" className={btnChip} disabled={offset + size >= count || busy} onClick={() => { setOffset(offset + size); setSelected([]); }}>Next</button>
  </div> : null;
  const productPagination = count > size || offset > 0 ? <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-rule)] px-4 py-2.5 text-xs text-[var(--ink-muted)]">
    <span>Showing {offset + 1}–{Math.min(offset + size, count)} of {count} products</span>
    <div className="flex items-center gap-2">
      <button type="button" className={btnChip} disabled={!offset || busy} onClick={() => setOffset(Math.max(0, offset - size))}>Previous</button>
      <span>Page {Math.floor(offset / size) + 1}</span>
      <button type="button" className={btnChip} disabled={offset + size >= count || busy} onClick={() => setOffset(offset + size)}>Next</button>
    </div>
  </div> : null;

  const tabClass = (active: boolean) => cn("-mb-px inline-flex h-10 items-center gap-2 border-b-2 px-0.5 text-[13px] font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-focus-ring",
    active ? "border-[var(--accent-tan)] text-[var(--ink-primary)]" : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]");

  if (!isProducts) return (
    <section data-catalogue-scroll aria-labelledby="pdf-import-heading" style={vizoraTokens}
      className="flex h-[calc(100dvh-3.75rem)] min-h-0 flex-col overflow-hidden bg-[var(--bg-page)] text-[13px] leading-[1.45] text-[var(--ink-dashboard)]">
      <header className={cn("grid shrink-0 gap-3 pt-5 pb-3 max-[820px]:pt-4", gutter)}>
        <Link href="/catalogue" aria-label="Back to saved catalogues" className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
          <ArrowLeft size={14} aria-hidden="true" /> Catalogue
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h2 id="pdf-import-heading" className="text-xl leading-[1.25] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">{tab === "review" ? "Review queue" : "PDF imports"}</h2>
            <p className="mt-0.5 max-w-[52ch] text-[12.5px] text-[var(--ink-secondary)]">Track PDF imports and review extracted products before adding them to your library.</p>
          </div>
          <button type="button" className={btnAccent} onClick={openUpload}><Upload aria-hidden="true" /> Upload Catalogue</button>
        </div>
      </header>
      <nav aria-label="PDF import views" className={cn("flex shrink-0 flex-wrap items-center gap-x-6 border-b border-[var(--border-rule)]", gutter)}>
        <button type="button" aria-current={tab === "documents" ? "page" : undefined} onClick={() => go("documents")} className={tabClass(tab === "documents")}>
          <FileText size={15} aria-hidden="true" /> Uploaded documents
        </button>
        <button type="button" aria-current={tab === "review" ? "page" : undefined} onClick={() => go("review")} className={tabClass(tab === "review")}>
          <ClipboardCheck size={15} aria-hidden="true" /> Review queue
          {!!metrics.data?.pending && tab === "documents" && <span className={cn("rounded-full px-2 py-0.5 text-[11px] tabular-nums", tone.warn)}>{metrics.data.pending}</span>}
        </button>
        {tab === "review" && <Link href="/products" className="ml-auto inline-flex h-10 items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
          View products <ArrowRight size={14} aria-hidden="true" />
        </Link>}
      </nav>
      <div ref={importsScroll} role="region" aria-label={tab === "documents" ? "Import list" : "Review results"} tabIndex={0}
        className={cn("grid min-h-0 flex-1 content-start gap-4 overflow-y-auto overscroll-contain py-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring", gutter)}>
        {feedbackBody}
        {current.isPaused && !current.data ? <p className="text-[13px] text-[var(--ink-secondary)]">This view has no offline data yet.</p> : current.isPending && <div role="status" className="grid gap-3">
          <span className="sr-only">Loading {tab === "review" ? "review queue" : "documents"}</span>
          {[0, 1, 2].map(index => <Skeleton key={index} className="h-24 rounded-[14px] bg-[var(--bg-chip)] motion-reduce:animate-none" />)}
        </div>}
        {tab === "documents" ? (
          <section aria-label="Uploaded documents" className="grid gap-3">
            {jobs.data?.count === 0 && <Empty title="Upload your first catalogue">
              <p>Choose a searchable or scanned PDF up to 20 MB.</p>
              <button type="button" className={cn(btnAccent, "mt-4")} onClick={openUpload}><Upload aria-hidden="true" /> Upload a PDF</button>
            </Empty>}
            {!!jobs.data?.count && <>
              <p role="status" className="text-xs tabular-nums text-[var(--ink-muted)]">{jobs.data.count} {jobs.data.count === 1 ? "document" : "documents"}</p>
              <div className="grid gap-3 @container">
                {jobs.data.jobs.map(job => <DocumentDetails key={job.id} job={job} busy={busy}
                  retry={() => void act({ action: "retry", id: job.id }, "Document queued for retry.", false, () => trackImport(job.id, jobName(job)))}
                  openReview={() => go("review", job)} openSource={() => setSourceDocument(job)}
                  requestDelete={isOwner ? () => { setDeleteError(""); setDeletingImport(job); } : undefined} />)}
              </div>
            </>}
          </section>
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <OptionSelect label="Review status" className="w-full sm:w-52" value={reviewStatus} onValueChange={value => { setReviewStatus(value); setOffset(0); setSelected([]); }}
                options={[{ value: "pending_review", label: "Review required" }, { value: "ready", label: "Ready for approval" },
                  { value: "draft", label: "Draft" }, { value: "active", label: "Approved" }, { value: "rejected", label: "Rejected" }]} />
              <input type="search" className={cn(fieldPill, "w-full sm:w-56")} aria-label="Search candidates" placeholder="Search name or SKU" value={reviewSearch}
                onChange={event => { setReviewSearch(event.target.value); setOffset(0); setSelected([]); }} />
              <OptionSelect label="Review category" className="w-full sm:w-52" value={reviewCategory || "all"}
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
                <OptionSelect label="Reassign category" value={batchCategory || "choose"}
                  onValueChange={value => setBatchCategory(value === "choose" ? "" : value)}
                  options={[{ value: "choose", label: "Reassign category" }, { value: "uncategorized", label: "Uncategorized" },
                    ...Object.keys(taxonomy).map(value => ({ value, label: value }))]} />
                <button type="button" className={btnSecondary} disabled={!batchCategory || busy} onClick={() => void act({ action: "batchCategory",
                  ids: selected, category: batchCategory === "uncategorized" ? null : batchCategory },
                  "Category updated. Confirm the revised reviews before approval.", false, () => setBatchCategory(""))}>Apply category</button>
              </div>}
            </div>
            {review.data && <p role="status" className="text-xs tabular-nums text-[var(--ink-muted)]">{review.data.count} {review.data.count === 1 ? "candidate" : "candidates"}</p>}
            {review.data && !review.data.candidates.length && <Empty title="No products in this queue"><p>{documentId ? "There are no products for this document and status." : "Extracted candidates appear here when a document is ready for review."}</p></Empty>}
            {review.data?.candidates.length ? <div className={cn(card, "divide-y divide-[var(--border-rule)] overflow-hidden")}>
              {review.data.candidates.map(candidate => {
                const ready = candidate.ready && !hasSkuConflict(candidate);
                return <article key={candidate.id} className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors duration-[120ms] motion-reduce:transition-none hover:bg-[var(--bg-row-selected)] sm:flex-nowrap">
                  {candidate.status !== "rejected" && candidate.status !== "active" && <input type="checkbox" className="size-4 shrink-0 accent-[var(--accent-tan)]" aria-label={`Select ${candidate.fields.name || candidate.fields.sku || "unnamed candidate"}`} checked={selected.includes(candidate.id)} disabled={busy}
                    onChange={event => setSelected(previous => event.target.checked ? [...previous, candidate.id] : previous.filter(id => id !== candidate.id))} />}
                  <div className="size-14 shrink-0 overflow-hidden rounded-lg border border-[var(--border-card)] bg-[var(--bg-avatar)]"><ProductImage url={candidate.imageUrl} /></div>
                  <div className="min-w-0 flex-1 basis-32">
                    <p className="break-words text-[13px] font-semibold text-[var(--ink-primary)]">{candidate.fields.name || "Unnamed product"}</p>
                    <p className="mt-0.5 break-words text-[11.5px] text-[var(--ink-muted)]">{candidate.documentName} · Page {candidate.source_page}</p>
                    <p className="mt-1 break-words text-xs text-[var(--ink-secondary)]">
                      {candidate.fields.sku ? <span className="font-medium tabular-nums text-[var(--ink-dashboard)]">{candidate.fields.sku}</span> : <span>No SKU</span>}
                      <span> · {[candidate.fields.category, candidate.fields.subcategory].filter(Boolean).join(" / ") || "Uncategorized"}</span>
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {candidate.status === "pending_review" && <span className={cn(chip, ready ? tone.won : tone.warn)}>{ready ? "Ready for approval" : "Review required"}</span>}
                      {candidate.duplicates.length > 0 && <span className={cn(chip, tone.warn)}>Possible duplicate</span>}
                    </div>
                    {candidate.decision && <p className="mt-1 text-xs text-[var(--ink-muted)]">{statusLabel(candidate.decision)}</p>}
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
      {deletingImport && <Dialog open onOpenChange={open => { if (!open && !busy) setDeletingImport(null); }}>
        <DialogContent className="max-w-md gap-0">
          <DialogHeader>
            <DialogTitle>Delete PDF import?</DialogTitle>
            <DialogDescription className="break-words">{jobName(deletingImport)}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 p-5">
            <p className="text-sm text-body">This permanently removes the PDF and its review entries. Products already added to your library stay there.</p>
            {deleteError && <p role="alert" className="text-sm text-danger">{deleteError}</p>}
          </div>
          <div className="flex justify-end gap-2 border-t border-hairline p-4">
            <Button autoFocus variant="outline" disabled={busy} onClick={() => setDeletingImport(null)}>Cancel</Button>
            <Button variant="danger" loading={busy} onClick={() => void deleteImport()}>Delete import</Button>
          </div>
        </DialogContent>
      </Dialog>}
      {uploading && <UploadDialog onClose={() => setUploading(false)} onQueued={(jobId, fileName) => { trackImport(jobId, fileName); go("documents"); invalidate(); }} />}
      {reviewing && <ReviewDialog candidate={reviewing}
        mergeCandidates={review.data?.candidates.filter(candidate => candidate.id !== reviewing.id &&
          candidate.document_id === reviewing.document_id && selected.includes(candidate.id)) ?? []}
        onClose={() => setReviewing(null)} onChange={notice => { setSelected([]); if (notice) setMessage(notice); invalidate(true); }} />}
    </section>
  );

  const detail = activeProduct ? <ProductDetails key={activeProduct.id} product={activeProduct} close={isMobile ? undefined : closeDetails}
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

  return <div style={vizoraTokens}
    className="flex h-[calc(100dvh-3.75rem)] min-h-0 flex-col overflow-hidden bg-[var(--bg-page)] text-[13px] leading-[1.45] text-[var(--ink-dashboard)]">
    <header className={cn("flex shrink-0 flex-wrap items-end justify-between gap-4 pt-5 pb-[18px] max-[820px]:pt-4", gutter)}>
      <div>
        <h2 className="text-xl leading-[1.25] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">Product Catalogue</h2>
        <p className="mt-0.5 text-[12.5px] text-[var(--ink-secondary)]">Showroom finishes, cabinetry, countertops, and manufacturer SKUs.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {isOwner && !showEmpty && <button type="button" className={btnSecondary} onClick={openAddProduct}><Plus aria-hidden="true" /> Add product</button>}
        <Link href="/catalogue?tab=documents" className={btnAccent}>Import Catalogue / PDF</Link>
      </div>
    </header>
    {hasFeedback && <div className={cn("grid shrink-0 gap-2 pb-3", gutter)}>{feedbackBody}</div>}
    <div className="min-h-0 flex-1 overflow-y-auto">
      {showEmpty ? <EmptyProducts onAdd={isOwner ? openAddProduct : undefined} /> : <div className="@container min-w-0 px-6 pb-9 max-[820px]:px-3.5 max-[820px]:pb-7">
        <section aria-label="Product list" className="overflow-hidden rounded-[14px] border border-[var(--border-card)] bg-[var(--bg-surface)]">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-rule)] px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <div role="group" aria-label="Product category" className="flex flex-wrap items-center gap-1.5">
                <FilterPill active={!category} onClick={() => { setCategory(""); setOffset(0); }}>All</FilterPill>
                {(products.data?.categories ?? []).map(item => <FilterPill key={item.id} active={category === item.id}
                  onClick={() => { setCategory(item.id); setOffset(0); }}>{item.name}</FilterPill>)}
              </div>
              <span aria-hidden="true" className="mx-1 h-4 w-px bg-[var(--border-rule)]" />
              <div role="group" aria-label="Product status" className="flex flex-wrap items-center gap-1.5">
                {([["active", "Active"], ["archived", "Archived"], ["all", "All products"]] as const).map(([value, label]) =>
                  <FilterPill key={value} active={status === value} onClick={() => { setStatus(value); setOffset(0); }}>{label}</FilterPill>)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input ref={productSearch} type="text" aria-label="Search products" maxLength={120} value={search} placeholder="Search SKU or product..."
                onChange={event => { setSearch(event.target.value); setOffset(0); }}
                className={cn(fieldPill, "w-[190px]")} />
              <div role="group" aria-label="Product view" className="flex shrink-0 gap-0.5">
                {([["table", "List view", List], ["grid", "Grid view", Grid2X2]] as const).map(([value, label, Icon]) =>
                  <button key={value} type="button" aria-label={label} aria-pressed={layout === value} onClick={() => setPreferredLayout(value)}
                    className={cn("inline-flex size-[30px] items-center justify-center rounded-lg transition-colors duration-150 motion-reduce:transition-none hover:bg-[var(--bg-chip)] hover:text-[var(--ink-primary)]",
                      layout === value ? "bg-[var(--bg-chip)] text-[var(--ink-primary)]" : "text-[var(--ink-secondary)]")}>
                    <Icon size={16} aria-hidden="true" />
                  </button>)}
              </div>
            </div>
          </div>
          <p className="sr-only" aria-live="polite">{count} {count === 1 ? "product" : "products"}</p>
          {products.data && products.data.products.length === 0 && <div className="p-4">
            <Empty title={filtered ? "No matching products" : "No active products yet"}>
              <p>{filtered ? "Change your search or filters to see more results." : "Add a product or choose another status."}</p>
              {filtered && <button type="button" className={cn(btnSecondary, "mt-4")} onClick={clearFilters}>Clear filters</button>}
            </Empty>
          </div>}
          {products.data?.products.length ? <ProductResults products={products.data.products} layout={layout}
            activeId={activeProduct?.id} select={id => {
              if (isMobile && document.activeElement instanceof HTMLElement) mobileOpener.current = document.activeElement;
              setActiveProductId(currentId => currentId === id ? null : id);
            }} /> : null}
          {current.isPaused && !current.data ? <p className="p-4 text-[13px] text-[var(--ink-secondary)]">This view has no offline data yet.</p> : current.isPending && <div role="status" className={cn("grid gap-3 p-4", layout === "grid" && "grid-cols-2")}>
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
      {/* The Sheet is portaled outside the root above, so it needs the tokens itself. */}
      <SheetContent side="right" style={vizoraTokens}
        className="flex h-dvh w-full max-w-none flex-col gap-0 border-0 bg-[var(--bg-page)] p-0 text-[var(--ink-dashboard)] sm:w-[min(36rem,90vw)] sm:max-w-none"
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
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {detail}
        </div>
      </SheetContent>
    </Sheet>
    {isOwner && (addingProduct || (editableProduct && activeProduct?.id === editableProduct.id)) && <ProductFormDialog
      key={addingProduct ? "new" : editableProduct?.id} open product={addingProduct ? null : editableProduct ?? null}
      categories={editData.data?.categories ?? products.data?.categories ?? []}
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

function DocumentDetails({ job, busy, retry, openReview, openSource, requestDelete }: {
  job: CatalogueJob; busy: boolean; retry: () => void; openReview: () => void; openSource: () => void; requestDelete?: () => void;
}) {
  const document = job.catalog_documents;
  const found = document.catalogue_candidates?.[0]?.count;
  const emptyImport = job.status === "completed" && found === 0;
  const working = job.status === "queued" || job.status === "processing";
  const customName = !!document.hints.catalogueName && document.hints.catalogueName !== document.name;
  const fileSize = document.file_size >= 1024 ** 2
    ? `${(document.file_size / 1024 ** 2).toFixed(1)} MB`
    : `${Math.max(1, Math.round(document.file_size / 1024))} KB`;
  const status = {
    queued: { label: "Queued", className: tone.neutral, detail: null },
    processing: { label: "Processing", className: tone.info, detail: null },
    review_required: { label: "Ready for review", className: tone.warn, detail: job.error_message },
    completed: { label: emptyImport ? "No products found" : "Completed", className: emptyImport ? tone.warn : tone.won, detail: job.error_message },
    failed: { label: "Failed", className: tone.lost, detail: job.error_message || "Extraction failed." },
  } as const;
  const state = status[job.status];
  return <article className={cn(card, "grid gap-3 p-4 @2xl:grid-cols-[minmax(0,1fr)_auto] @2xl:items-center @2xl:gap-x-5")}>
    <div className="flex min-w-0 items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-[var(--border-card)] bg-[var(--bg-avatar)] text-[var(--ink-secondary)]"><FileText size={18} aria-hidden="true" /></span>
      <div className="min-w-0">
        <h3 className="break-words text-[13px] font-semibold leading-5 text-[var(--ink-primary)]">{jobName(job)}</h3>
        <p className="mt-0.5 break-words text-xs leading-5 text-[var(--ink-muted)]">
          {customName && <span>{document.name} · </span>}{fileSize}{document.page_count ? ` · ${document.page_count} pages` : ""}
          {" · "}<time dateTime={document.created_at}>{date(document.created_at)}</time>
        </p>
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2 @2xl:justify-end">
      <span className={cn(chip, state.className)}>{state.label}</span>
      {!working && found !== undefined && <span className="text-xs tabular-nums text-[var(--ink-muted)]">{found} {found === 1 ? "product" : "products"} found</span>}
      {(job.status === "failed" || emptyImport) && <button type="button" className={btnChip} disabled={busy} onClick={retry}>Retry</button>}
      {!working && !!document.page_count && <button type="button" className={btnChip} onClick={openSource}>Browse source</button>}
      {job.status === "review_required" && <button type="button" className={btnChip} onClick={openReview}>Review products <ArrowRight aria-hidden="true" /></button>}
      {!working && requestDelete && <button type="button" className={cn(iconBtn, "hover:text-[var(--status-lost-ink)]")} disabled={busy}
        aria-label={`Delete import ${jobName(job)}`} title="Delete import" onClick={requestDelete}><Trash2 aria-hidden="true" /></button>}
    </div>
    {job.status === "processing" && <div className="col-span-full flex items-center gap-3">
      <progress className="h-1.5 min-w-0 flex-1 accent-[var(--accent-tan)]" aria-label={`Extraction progress for ${jobName(job)}`} max={100} value={job.progress} />
      <span className="text-xs tabular-nums text-[var(--ink-muted)]">{job.progress}%</span>
    </div>}
    {!!job.extraction_issues?.length && <details className="col-span-full text-xs text-[var(--ink-secondary)]">
      <summary className="cursor-pointer">Extraction issues ({job.extraction_issues.length})</summary>
      <ul className="mt-1 list-disc pl-4">{job.extraction_issues.map((issue, index) => <li key={index}>
        Page {issue.page}{issue.ordinal !== undefined ? ` · Candidate ${issue.ordinal + 1}` : ""} · {statusLabel(issue.step)}
      </li>)}</ul>
    </details>}
    {state.detail && <p className={cn("col-span-full border-t border-[var(--border-rule)] pt-2 text-xs leading-5",
      job.status === "failed" ? "text-[var(--status-lost-ink)]" : "text-[var(--ink-secondary)]")}>{state.detail}</p>}
  </article>;
}

function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="rounded-[14px] border border-dashed border-[var(--border-input)] bg-[var(--bg-chip)] px-5 py-10 text-center">
    <h3 className="mb-1 text-[13px] font-semibold text-[var(--ink-primary)]">{title}</h3><div className="text-xs text-[var(--ink-secondary)]">{children}</div>
  </div>;
}

function EmptyProducts({ onAdd }: { onAdd?: React.MouseEventHandler<HTMLButtonElement> }) {
  return <section aria-labelledby="catalogue-empty-title" className="grid min-h-80 place-content-center px-4 py-10 text-center">
    <div className="mx-auto mb-4 grid size-12 place-items-center rounded-xl border border-[var(--border-card)] bg-[var(--bg-avatar)] text-[var(--ink-secondary)]"><Boxes aria-hidden="true" size={22} /></div>
    <h2 id="catalogue-empty-title" className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">No products yet</h2>
    <p className="mt-1.5 text-[12.5px] text-[var(--ink-secondary)]">Add a product manually or import products from a PDF.</p>
    <div className="mt-5 flex flex-wrap justify-center gap-2">
      {onAdd && <button type="button" className={btnAccent} onClick={onAdd}><Plus aria-hidden="true" /> Add product</button>}
      <Link href="/catalogue?tab=documents" className={btnSecondary}>Import from PDF</Link>
    </div>
  </section>;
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
    return <ul className="grid grid-cols-2 gap-3 p-4 @lg:gap-4 @3xl:grid-cols-3">
      {products.map(product => {
        const active = activeId === product.id;
        const finish = product.finish_color || product.catalogue_attributes.colour;
        return <li key={product.id} className="min-w-0">
          <button type="button" aria-label={product.name} aria-expanded={active}
            aria-controls={active ? "catalogue-product-details" : undefined} onClick={() => select(product.id)}
            className={cn("group flex h-full w-full flex-col overflow-hidden rounded-[14px] border bg-[var(--bg-surface)] text-left transition-colors hover:border-[var(--border-input)] focus-visible:outline-2 focus-visible:outline-focus-ring motion-reduce:transition-none",
              active ? "border-[var(--accent-tan)] ring-1 ring-[var(--accent-tan)]" : "border-[var(--border-card)]")}>
            <span className="relative block aspect-[4/3] w-full shrink-0 bg-[var(--bg-avatar)]">
              <span className="absolute inset-0"><ProductImage url={product.assets[0]?.url} cover /></span>
              {product.status === "archived" && <span className={cn(chip, "absolute top-2 left-2 border border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]")}>Archived</span>}
            </span>
            <span className="grid flex-1 content-start gap-1 p-3 @lg:p-4">
              {product.category && <span className="block truncate text-xs text-[var(--ink-muted)]">{product.category}</span>}
              <span className="line-clamp-2 break-words text-[13px] font-semibold leading-snug text-[var(--ink-primary)] group-hover:underline @lg:text-sm">{product.name}</span>
              <span className="block truncate text-xs text-[var(--ink-secondary)]">{[product.sku, finish].filter(Boolean).join(" · ")}</span>
            </span>
          </button>
        </li>;
      })}
    </ul>;
  }

  const cell = "border-b border-[var(--border-rule)] px-3.5 py-[11px] align-middle text-[13px] text-[var(--ink-dashboard)]";
  return <div className="w-full overflow-x-auto">
    <table className="w-full border-collapse text-left">
      <thead>
        <tr>{["Product", "SKU", "Category", "Finish", "Unit Price", "Availability"].map(heading =>
          <th key={heading} scope="col" className="border-b border-[var(--border-rule)] bg-[var(--bg-chip)] px-3.5 py-[9px] text-[11px] font-semibold whitespace-nowrap text-[var(--ink-muted)] select-none">{heading}</th>)}
        </tr>
      </thead>
      <tbody>{products.map(product => {
        const active = activeId === product.id;
        const attributes = product.catalogue_attributes;
        const colour = readProductColour(attributes);
        const finish = product.finish_color || colour.name;
        const price = formatPrice(attributes.price, attributes.currency, attributes.pricingUnit);
        const state = availability[product.status] ?? { label: statusLabel(product.status), className: availability.archived.className };
        return <tr key={product.id}
          onClick={event => { if (!(event.target as HTMLElement).closest("button,a")) select(product.id); }}
          className={cn("cursor-pointer transition-colors duration-[120ms] motion-reduce:transition-none hover:bg-[var(--bg-row-selected)] [&:last-child>td]:border-b-0 [&:last-child>th]:border-b-0",
            active && "bg-[var(--bg-row-selected)]")}>
          <th scope="row" className={cn(cell, "font-normal")}>
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="size-[38px] shrink-0 overflow-hidden rounded-lg border border-[var(--border-card)] bg-[var(--bg-avatar)]">
                <ProductImage url={product.assets[0]?.url} cover />
              </span>
              <div className="min-w-0">
                <button type="button" aria-expanded={active} aria-controls={active ? "catalogue-product-details" : undefined} onClick={() => select(product.id)}
                  className="block text-left font-semibold break-words text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-focus-ring">{product.name}</button>
                {product.brand && <span className="block text-[11.5px] text-[var(--ink-muted)]">{product.brand}</span>}
              </div>
            </div>
          </th>
          <td className={cn(cell, "text-[var(--ink-secondary)] tabular-nums")}>{product.sku ?? "—"}</td>
          <td className={cell}>{product.category || "—"}</td>
          <td className={cell}>{finish
            ? <span className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-dashboard)]">
                {colour.hex && <span aria-hidden="true" className="size-3 shrink-0 rounded-full border border-[rgba(17,17,17,0.14)]" style={{ backgroundColor: colour.hex }} />}
                {finish}
              </span>
            : <span className="text-[var(--ink-muted)]">—</span>}</td>
          <td className={cn(cell, "font-semibold tabular-nums")}>{price || <span className="font-normal text-[var(--ink-muted)]">—</span>}</td>
          <td className={cell}><span className={cn(chip, state.className)}>{state.label}</span></td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

const assetLabels = {
  photograph: "Product photo",
  material_sample: "Material sample",
  seamless_texture: "Texture",
  technical: "Technical image",
} as const;

function ProductDetails({ product, close, busy, onStatusChange, onEdit, openingEditor, editUnavailable }: {
  product: CatalogueProduct;
  close?: () => void;
  busy: boolean;
  onStatusChange?: () => void;
  onEdit?: React.MouseEventHandler<HTMLButtonElement>;
  openingEditor: boolean;
  editUnavailable: boolean;
}) {
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const images = product.assets.filter(asset => asset.url);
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

  return <aside id="catalogue-product-details" aria-label="Product details" className="@container grid min-w-0 content-start gap-5 bg-[var(--bg-page)] p-4 text-[13px] leading-[1.45] text-[var(--ink-dashboard)] sm:p-6">
    <header className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">Product preview</p>
        <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">{[product.category, attributes.subcategory].filter(Boolean).join(" / ") || "Product catalogue"}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {onEdit && <button type="button" className={btnSecondary} onClick={onEdit} disabled={busy || openingEditor}>
          {openingEditor ? "Opening…" : <><Pencil aria-hidden="true" /> Edit</>}
        </button>}
        {close && <button type="button" className={cn(btnSecondary, "w-[34px] px-0")} aria-label="Close product details" onClick={close}><X aria-hidden="true" /></button>}
      </div>
    </header>
    {editUnavailable && <p role="alert" className="-mt-3 text-xs text-[var(--status-lost-ink)]">Couldn’t load the product editor. Try again.</p>}

    {activeImage && <section aria-label="Product images" className="grid gap-3">
      <div className="relative aspect-[4/3] max-h-[min(56vh,34rem)] overflow-hidden rounded-[16px] border border-[var(--border-card)] bg-[var(--bg-avatar)] shadow-[0_12px_32px_rgba(17,17,17,0.06)]">
        <div className="absolute inset-0"><ProductImage url={activeImage.url} alt={`${product.name} · ${activeImage.asset_metadata.origin === "source_page_fallback" ? "Catalogue source page" : assetLabels[activeImage.asset_type]}`} /></div>
        {product.status === "archived" && <span className={cn(chip, "absolute left-3 top-3 border border-[var(--border-card)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]")}>Archived</span>}
      </div>
      {activeImage.asset_metadata.origin === "source_page_fallback" && <p className="text-xs text-[var(--ink-muted)]">Catalogue source page</p>}
      {images.length > 1 && <div role="group" aria-label="Choose product image" className="flex gap-2 overflow-x-auto p-1">
        {images.map((asset, index) => <button key={asset.id} type="button" aria-pressed={asset.id === activeImage.id}
          aria-label={`${assetLabels[asset.asset_type]} ${index + 1}`} onClick={() => setSelectedImageId(asset.id)}
          className={cn("size-14 shrink-0 overflow-hidden rounded-lg border bg-[var(--bg-avatar)] focus-visible:outline-2 focus-visible:outline-focus-ring",
            asset.id === activeImage.id ? "border-[var(--accent-tan)] ring-1 ring-[var(--accent-tan)]" : "border-[var(--border-card)] hover:border-[var(--border-input)]")}>
          <ProductImage url={asset.url} cover />
        </button>)}
      </div>}
    </section>}

    <section className={cn(card, "grid gap-3 p-4 shadow-[0_4px_16px_rgba(17,17,17,0.03)]")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="break-words text-xl font-semibold leading-tight tracking-[-0.025em] text-[var(--ink-primary)] @lg:text-2xl">{product.name}</h2>
          <p className="mt-1 break-all text-xs tabular-nums text-[var(--ink-secondary)]">{product.sku ? `SKU ${product.sku}` : "No supplier SKU"}</p>
        </div>
        <span className={cn(chip, "shrink-0 !px-2.5 !py-1", (availability[product.status] ?? availability.archived).className)}>
          {(availability[product.status] ?? { label: statusLabel(product.status) }).label}
        </span>
      </div>
      {product.description && <p className="whitespace-pre-wrap break-words border-t border-[var(--border-rule)] pt-3 text-[13px] leading-6 text-[var(--ink-secondary)]">{product.description}</p>}
      {(product.brand || product.manufacturer || attributes.price) && <dl className="grid grid-cols-2 gap-3 border-t border-[var(--border-rule)] pt-3">
        {product.brand && <div className="min-w-0"><dt className="text-[11px] text-[var(--ink-muted)]">Brand</dt><dd className="mt-0.5 break-words text-xs font-medium text-[var(--ink-primary)]">{product.brand}</dd></div>}
        {product.manufacturer && <div className="min-w-0"><dt className="text-[11px] text-[var(--ink-muted)]">Manufacturer</dt><dd className="mt-0.5 break-words text-xs font-medium text-[var(--ink-primary)]">{product.manufacturer}</dd></div>}
        {attributes.price && <div className="min-w-0"><dt className="text-[11px] text-[var(--ink-muted)]">Price</dt><dd className="mt-0.5 break-words text-xs font-semibold text-[var(--ink-primary)]">{formatPrice(attributes.price, attributes.currency, attributes.pricingUnit)}</dd></div>}
      </dl>}
    </section>

    {product.variants.length > 0 && <section className="grid gap-2">
      <h3 className={sectionLabel}>Variants</h3>
      <ul className="divide-y divide-[var(--border-rule)] overflow-hidden rounded-[12px] border border-[var(--border-card)] bg-[var(--bg-surface)]">
        {product.variants.map(variant => <li key={variant.id} className="grid gap-1 break-words px-3.5 py-3 text-[13px] text-[var(--ink-primary)]">
          <span>{variant.label}</span>
          {variant.sku && <span className="text-xs tabular-nums text-[var(--ink-muted)]">{variant.sku}</span>}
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
              <dt className="text-[11px] text-[var(--ink-muted)]">{label}</dt>
              <dd className="mt-1 flex items-center gap-2 break-words text-xs font-medium text-[var(--ink-primary)]">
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
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-[13px] font-semibold text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-focus-ring [&::-webkit-details-marker]:hidden">
        Specifications <ChevronRight size={16} aria-hidden="true" className="text-[var(--ink-muted)] group-open:rotate-90" />
      </summary>
      <p className="whitespace-pre-wrap break-words border-t border-[var(--border-rule)] p-4 text-[13px] leading-6 text-[var(--ink-secondary)]">{attributes.specifications}</p>
    </details>}

    {onStatusChange && <div className="flex justify-end border-t border-[var(--border-rule)] pt-4">
      <button type="button" className={btnSecondary} disabled={busy} onClick={onStatusChange}>
        {busy ? "Working…" : product.status === "active" ? "Archive product" : "Restore product"}
      </button>
    </div>}
  </aside>;
}