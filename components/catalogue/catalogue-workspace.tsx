"use client";

/* eslint-disable @next/next/no-img-element -- Existing product images use private signed URLs. */

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Boxes, ChevronRight, ClipboardCheck, FileText, Grid2X2, ImageIcon, List, Plus, Search, Upload, X } from "lucide-react";
import { WorkspaceSplitView } from "@/components/app/workspace-split-view";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/option-select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useWorkspaceRole } from "@/components/app/workspace-role-context";
import { apiFetch } from "@/lib/client-api";
import { useInvalidateWorkspaceQueries } from "@/lib/queries";
import type { CatalogueJob, CatalogueProduct, ProductOverviewStats, ProductPage, ReviewCandidate } from "@/lib/catalogue/types";
import { ProductOverview } from "./product-overview";
import { UploadDialog } from "./upload-dialog";
import { ReviewDialog, catalogueAction } from "./review-dialog";

const endpoint = "/api/catalogue";
const size = 24;
const date = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: "medium" });
const statusLabel = (status: string) => status.replaceAll("_", " ").replace(/^./, letter => letter.toUpperCase());

type Metrics = { total: number; active: number; draft: number; pending: number };

function useCatalogue<T>(view: string, params: Record<string, string> = {}, enabled = true) {
  const query = new URLSearchParams({ view, ...Object.fromEntries(Object.entries(params).filter(([, value]) => value)) });
  return useQuery({
    queryKey: ["product-catalogue", query.toString()],
    queryFn: ({ signal }) => apiFetch<T>(endpoint + "?" + query, { signal }),
    refetchInterval: view === "jobs" || view === "metrics" ? 4000 : false,
    enabled,
  });
}

export function CatalogueWorkspace({ initialTab }: { initialTab: "products" | "documents" | "review" }) {
  const { isOwner } = useWorkspaceRole();
  const queryClient = useQueryClient();
  const invalidateExisting = useInvalidateWorkspaceQueries();
  const params = useSearchParams();
  const isProducts = initialTab === "products";
  const tab = isProducts ? "products" : params.get("tab") === "review" ? "review" : "documents";
  const documentFilter = tab === "review" ? params.get("document") ?? "" : "";
  const documentId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(documentFilter) ? documentFilter : "";
  const [layout, setLayout] = useState("table");
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("active");
  const [reviewStatus, setReviewStatus] = useState("pending_review");
  const [reviewDocument, setReviewDocument] = useState<CatalogueJob | null>(null);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [reviewing, setReviewing] = useState<ReviewCandidate | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const metrics = useCatalogue<Metrics>("metrics");
  const products = useCatalogue<ProductPage>("products", { search, category, status: status === "all" ? "" : status, offset: String(offset) }, tab === "products");
  const jobs = useCatalogue<{ jobs: CatalogueJob[]; count: number }>("jobs", { offset: String(tab === "documents" ? offset : 0) }, !isProducts);
  const review = useCatalogue<{ candidates: ReviewCandidate[]; count: number }>("review",
    { document: documentId, status: reviewStatus, offset: String(offset) }, tab === "review");
  const activeProduct = products.data?.products.find(product => product.id === activeProductId);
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
  const overview = useCatalogue<ProductOverviewStats>("overview", {
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }, isProducts && !activeProduct && !showEmpty);
  const filtered = !!search || !!category || status !== "active";

  function go(next: "documents" | "review", document?: CatalogueJob) {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    if (document) url.searchParams.set("document", document.document_id);
    else url.searchParams.delete("document");
    if (url.href !== window.location.href) {
      window.history.pushState(null, "", url);
      window.scrollTo({ top: 0 });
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
  async function act(payload: object, success: string, clearActive = false) {
    setBusy(true);
    setMessage("");
    setActionError("");
    try {
      await catalogueAction(payload);
      setSelected([]);
      if (clearActive) setActiveProductId(null);
      setMessage(success);
      invalidate(true);
    } catch (failure) {
      setActionError((failure as Error).message);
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

  const feedback = <>
    {message ? <p role="status" className="rounded-control border border-hairline bg-surface-card p-3 text-sm">{message}</p> : null}
    {actionError || current.error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-danger/20 bg-danger-soft p-3 text-sm text-danger">
      <p>{actionError || (migrationPending ? "Catalogue setup is pending. Apply the database migration to load this view." : current.error?.message)}</p>
      {current.error && <Button size="sm" variant="outline" onClick={() => void current.refetch()}>Reload list</Button>}
    </div> : null}
  </>;
  const pagination = count > size || offset > 0 ? <div className="flex flex-wrap items-center justify-end gap-2 p-3 text-sm">
    <Button variant="outline" size="sm" disabled={!offset || busy} onClick={() => { setOffset(Math.max(0, offset - size)); setSelected([]); }}>Previous</Button>
    <span>Page {Math.floor(offset / size) + 1}</span>
    <Button variant="outline" size="sm" disabled={offset + size >= count || busy} onClick={() => { setOffset(offset + size); setSelected([]); }}>Next</Button>
  </div> : null;

  if (!isProducts) return (
    <section aria-labelledby="pdf-import-heading" className="mx-auto grid w-full max-w-[100rem] content-start gap-4 bg-canvas px-4 py-5 md:px-6 md:py-6">
      <Button asChild variant="ghost" size="sm" className="w-fit">
        <Link href="/catalogue"><ArrowLeft size={16} aria-hidden="true" /> Saved catalogues</Link>
      </Button>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="pdf-import-heading" className="text-2xl font-semibold tracking-tight text-ink">{tab === "review" ? "Review queue" : "PDF imports"}</h2>
          <p className="mt-1 text-sm text-muted">{tab === "review" ? "Check extracted products before adding them to your library." : "Upload a PDF and track extraction progress."}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab === "documents" ? (
            <Button variant="secondary" onClick={() => go("review")}>
              <ClipboardCheck size={16} aria-hidden="true" /> Review queue
              {metrics.data?.pending ? <Badge variant="accent">{metrics.data.pending}</Badge> : null}
            </Button>
          ) : <>
            <Button variant="secondary" onClick={() => go("documents")}><FileText size={16} aria-hidden="true" /> Uploaded documents</Button>
            <Button asChild variant="outline"><Link href="/products">View products <ArrowRight size={16} aria-hidden="true" /></Link></Button>
          </>}
          <Button onClick={openUpload}><Upload size={16} aria-hidden="true" /> Upload Catalogue</Button>
        </div>
      </header>
      {feedback}
      {current.isPending && <div role="status" className="grid gap-3">
        <span className="sr-only">Loading {tab === "review" ? "review queue" : "documents"}</span>
        {[0, 1, 2].map(index => <Skeleton key={index} className="h-24 rounded-panel bg-surface-card motion-reduce:animate-none" />)}
      </div>}
      {tab === "documents" ? (
        <section aria-label="Uploaded documents" className="grid gap-3">
          {jobs.data && jobs.data.count > 0 && <p role="status" className="text-sm text-muted">{jobs.data.count} {jobs.data.count === 1 ? "document" : "documents"}</p>}
          {jobs.data?.count === 0 && <Empty title="Upload your first catalogue"><p>Choose a searchable or scanned product PDF to get started.</p></Empty>}
          {jobs.data?.jobs.map(job => <DocumentDetails
            key={job.id}
            job={job}
            busy={busy}
            retry={() => void act({ action: "retry", id: job.id }, "Document queued for retry.")}
            openReview={() => go("review", job)}
          />)}
        </section>
      ) : (
        <div className="grid gap-4">
          <Card className="flex flex-wrap items-center gap-2 p-3">
            <OptionSelect label="Review status" className="w-full sm:w-52" value={reviewStatus} onValueChange={value => { setReviewStatus(value); setOffset(0); setSelected([]); }}
              options={[{ value: "pending_review", label: "Pending review" }, { value: "draft", label: "Draft" }, { value: "rejected", label: "Rejected" }]} />
            {documentId && <Button variant="outline" className="max-w-full" aria-label={`Clear document filter for ${documentName}`} onClick={() => go("review")}>
              <span className="truncate">{documentName}</span><X size={16} className="shrink-0" aria-hidden="true" />
            </Button>}
            {selected.length > 0 && <Button className="sm:ml-auto" loading={busy} onClick={() => void act({ action: "approve", ids: selected }, "Selected products approved.")}>Approve selected ({selected.length})</Button>}
          </Card>
          {review.data && <p role="status" className="text-sm text-muted">{review.data.count} {review.data.count === 1 ? "candidate" : "candidates"}</p>}
          {review.data && !review.data.candidates.length && <Empty title="No products in this queue"><p>{documentId ? "There are no products for this document and status." : "Extracted candidates appear here when a document is ready for review."}</p></Empty>}
          {review.data?.candidates.length ? <Card className="divide-y divide-hairline overflow-hidden">
            {review.data.candidates.map(candidate => <article key={candidate.id} className="flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap sm:p-4">
              {candidate.status !== "rejected" && <input type="checkbox" className="size-4 shrink-0 accent-accent" aria-label={`Select ${candidate.fields.name || candidate.fields.sku || "unnamed candidate"}`} checked={selected.includes(candidate.id)} disabled={!candidate.fields.name || busy}
                onChange={event => setSelected(previous => event.target.checked ? [...previous, candidate.id] : previous.filter(id => id !== candidate.id))} />}
              <div className="size-12 shrink-0 overflow-hidden rounded-control border border-hairline"><ProductImage url={candidate.imageUrl} /></div>
              <div className="min-w-0 flex-1 basis-32">
                <p className="break-words text-sm font-semibold">{candidate.fields.name || "Unnamed product"}</p>
                <p className="break-words text-xs text-muted">{candidate.fields.sku ? `${candidate.fields.sku} · ` : ""}{candidate.documentName} · Page {candidate.source_page}</p>
                {candidate.duplicates.length > 0 && <Badge variant="warning" className="mt-1">Possible duplicate</Badge>}
                {candidate.decision && <p className="mt-1 text-xs text-muted">{statusLabel(candidate.decision)}</p>}
              </div>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => setReviewing(candidate)}>{candidate.status === "rejected" ? "View evidence" : "Review"}</Button>
            </article>)}
          </Card> : null}
        </div>
      )}
      {pagination}
      {uploading && <UploadDialog onClose={() => setUploading(false)} onQueued={() => { go("documents"); invalidate(); }} />}
      {reviewing && <ReviewDialog candidate={reviewing} onClose={() => setReviewing(null)} onChange={notice => { setSelected([]); if (notice) setMessage(notice); invalidate(true); }} />}
    </section>
  );

  return <div className="flex h-[calc(100dvh-3.5rem)] flex-col">
    {feedback}
    <WorkspaceSplitView
      className="h-auto flex-1"
      listLabel="Products"
      detailLabel={activeProduct?.name ?? "Product overview"}
      listHidden={showEmpty}
      detail={activeProduct ? <ProductDetails product={activeProduct} close={closeDetails}
        busy={busy} onStatusChange={isOwner ? () => changeProduct(activeProduct) : undefined} /> : null}
      emptyDetail={showEmpty ? <EmptyProducts isOwner={isOwner} /> : <ProductOverview isOwner={isOwner} active={metrics.data?.active}
        archived={metrics.data && metrics.data.total - metrics.data.draft - metrics.data.pending - metrics.data.active}
        stats={overview.data} loading={overview.isPending} error={!!overview.error} retry={() => void overview.refetch()} />}
      list={<div className="space-y-3">
        <div className="sticky top-0 z-10 space-y-2 border-b border-hairline bg-surface-soft p-3">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search aria-hidden="true" size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
              <Input aria-label="Search products" type="search" maxLength={120} value={search} placeholder="Search name, SKU or finish"
                className="pl-9" onChange={event => { setSearch(event.target.value); setOffset(0); }} />
            </div>
            <Button size="icon" variant="ghost" aria-label={layout === "table" ? "Grid view" : "Table view"} title={layout === "table" ? "Grid view" : "Table view"} onClick={() => setLayout(layout === "table" ? "grid" : "table")}>
              {layout === "table" ? <Grid2X2 size={17} /> : <List size={17} />}
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <OptionSelect label="Category" value={category || "all"} onValueChange={value => { setCategory(value === "all" ? "" : value); setOffset(0); }}
              options={[{ value: "all", label: "All categories" }, ...(products.data?.categories ?? []).map(item => ({ value: item.id, label: item.name }))]} />
            <OptionSelect label="Product status" value={status} onValueChange={value => { setStatus(value); setOffset(0); }}
              options={[{ value: "active", label: "Active" }, { value: "archived", label: "Archived" }, { value: "all", label: "All products" }]} />
          </div>
        </div>
        {products.data && !products.data.products.length ? <Empty title={filtered ? "No matching products" : "No active products yet"}>
          <p>{filtered ? "Change your search or filters to see more results." : "Add a product or choose another status."}</p>
          {filtered ? <Button className="mt-4" variant="outline" size="sm" onClick={clearFilters}>Clear filters</Button> : null}
        </Empty> : null}
        {products.data?.products.length ? <>
          <p className="px-3 text-xs text-muted" aria-live="polite">{count} {count === 1 ? "product" : "products"}</p>
          <ProductResults products={products.data.products} layout={layout}
            activeId={activeProduct?.id} select={id => setActiveProductId(currentId => currentId === id ? null : id)} />
        </> : null}
        {current.isPending && <p role="status" className="text-sm text-muted">Loading…</p>}
      </div>}
      listFooter={pagination}
    />
  </div>;
}

function jobName(job: CatalogueJob) {
  return job.catalog_documents.hints.catalogueName || job.catalog_documents.name;
}

function DocumentDetails({ job, busy, retry, openReview }: {
  job: CatalogueJob; busy: boolean; retry: () => void; openReview: () => void;
}) {
  const document = job.catalog_documents;
  const status = {
    queued: { label: "Queued", variant: "outline", detail: "Waiting for the catalogue worker." },
    processing: { label: "Processing", variant: "accent", detail: "Reading product information locally." },
    review_required: { label: "Ready for review", variant: "warning", detail: null },
    completed: { label: "Completed", variant: "success", detail: null },
    failed: { label: "Failed", variant: "danger", detail: job.error_message || "Extraction failed." },
  } as const;
  const state = status[job.status];
  return <article>
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-control bg-surface-card text-muted"><FileText size={18} aria-hidden="true" /></span>
          <div className="min-w-0">
            <CardTitle className="break-words text-base">{jobName(job)}</CardTitle>
            <CardDescription>{date(document.created_at)} · {Math.max(1, Math.round(document.file_size / 1024))} KB{document.page_count ? ` · ${document.page_count} pages` : ""}</CardDescription>
            {document.hints.catalogueName && <p className="break-all text-xs text-muted">{document.name}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={state.variant}>{state.label}</Badge>
          {job.status === "failed" && <Button size="sm" variant="outline" disabled={busy} onClick={retry}>Retry</Button>}
          {job.status === "review_required" && <Button size="sm" onClick={openReview}>Review products <ArrowRight size={16} aria-hidden="true" /></Button>}
        </div>
      </CardHeader>
      {state.detail && <CardContent className="grid gap-3 px-4 pb-4 sm:px-5 sm:pb-5">
        <p className={job.status === "failed" ? "text-sm text-danger" : "text-sm text-muted"}>{state.detail}</p>
        {job.status === "processing" && <div className="flex items-center gap-3">
          <progress className="h-2 min-w-0 flex-1 accent-accent" aria-label={`Extraction progress for ${jobName(job)}`} max={100} value={job.progress} />
          <span className="text-sm tabular-nums text-muted">{job.progress}%</span>
        </div>}
      </CardContent>}
    </Card>
  </article>;
}

function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-hairline-strong bg-surface-soft px-5 py-10 text-center">
    <h3 className="mb-2 font-semibold">{title}</h3><div className="text-sm text-body">{children}</div>
  </div>;
}

function EmptyProducts({ isOwner }: { isOwner: boolean }) {
  return <section aria-labelledby="catalogue-empty-title" className="grid min-h-80 place-content-center px-4 py-10 text-center">
    <div className="mx-auto mb-4 grid size-12 place-items-center rounded-xl bg-accent-soft text-accent"><Boxes aria-hidden="true" size={22} /></div>
    <h2 id="catalogue-empty-title" className="text-xl font-semibold tracking-tight">No products yet</h2>
    <p className="mt-2 text-sm text-muted">Add a product manually or import products from a PDF.</p>
    <div className="mt-5 flex flex-wrap justify-center gap-2">
      {isOwner && <Button asChild><Link href="/products/manage?add=1"><Plus size={16} /> Add Product</Link></Button>}
      <Button variant="outline" asChild><Link href="/catalogue?tab=documents">Import from PDF</Link></Button>
    </div>
  </section>;
}

function ProductImage({ url }: { url?: string | null }) {
  return url ? <img src={url} alt="" loading="lazy" className="h-full w-full object-contain" />
    : <div className="grid h-full w-full place-items-center bg-surface-card text-muted" aria-label="No image"><ImageIcon size={20} /></div>;
}

function ProductResults({ products, layout, activeId, select }: {
  products: CatalogueProduct[]; layout: string; activeId?: string; select: (id: string) => void;
}) {
  const detailsButton = (product: CatalogueProduct) => <Button size="icon" variant="ghost"
    aria-label={`Details for ${product.name}`} aria-expanded={activeId === product.id}
    aria-controls={activeId === product.id ? "catalogue-product-details" : undefined}
    onClick={() => select(product.id)}>
    <ChevronRight size={18} aria-hidden="true" />
  </Button>;
  const nameButton = (product: CatalogueProduct) => (
    <button type="button" aria-expanded={activeId === product.id} aria-controls={activeId === product.id ? "catalogue-product-details" : undefined}
      onClick={() => select(product.id)} className="line-clamp-2 break-words text-left font-semibold text-ink hover:text-accent focus-visible:outline-2 focus-visible:outline-accent">
      {product.name}
    </button>
  );

  if (layout === "table") {
    return <div className="overflow-hidden bg-surface-soft">
      <table className="w-full table-fixed text-left text-sm">
        <thead className="bg-surface-card text-xs text-muted"><tr>
          <th scope="col" className="px-3 py-2.5 font-semibold">Product</th>
          <th scope="col" className="w-12"><span className="sr-only">Details</span></th>
        </tr></thead>
        <tbody>{products.map(product => {
          const active = activeId === product.id;
          return <tr key={product.id}
            onClick={event => { if (!(event.target as HTMLElement).closest("button,a")) select(product.id); }}
            className={`cursor-pointer border-t border-hairline transition-colors ${active ? "bg-accent-soft" : "hover:bg-surface-card"} ${product.status !== "active" ? "text-body" : ""}`}>
            <th scope="row" className={`border-l-2 px-3 py-2.5 font-normal ${active ? "border-l-accent" : "border-l-transparent"}`}>
              <div className="flex items-center gap-3">
                <div className="size-9 shrink-0 overflow-hidden rounded-control border border-hairline bg-surface-card"><ProductImage url={product.assets[0]?.url} /></div>
                <div className="min-w-0">
                  {nameButton(product)}
                  <p className="mt-0.5 truncate text-xs text-muted" title={product.sku}>{product.sku}</p>
                  <Badge className="mt-1">{statusLabel(product.status)}</Badge>
                </div>
              </div>
            </th>
            <td className="pr-1 text-right">{detailsButton(product)}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>;
  }

  const attributes = (product: CatalogueProduct) => [product.brand || product.manufacturer, product.category,
    [product.material_type, product.finish_color, product.catalogue_attributes.colour].filter(Boolean).join(" / ")];
  return <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-2">{products.map(product =>
    <article key={product.id} className={activeId === product.id ? "min-w-0 overflow-hidden rounded-xl border border-accent bg-accent-soft" : "min-w-0 overflow-hidden rounded-xl border border-hairline bg-surface-soft"}>
      <div className="aspect-[4/3] bg-surface-card"><ProductImage url={product.assets[0]?.url} /></div>
      <div className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-2"><h3>{nameButton(product)}</h3><Badge>{statusLabel(product.status)}</Badge></div>
        <p className="break-all text-xs text-muted">{product.sku}</p>
        <p className="break-words text-sm text-body">{attributes(product).filter(Boolean).join(" · ") || "No product attributes"}</p>
        <div className="flex items-center justify-between border-t border-hairline pt-2"><span className="text-xs text-muted">{date(product.updated_at)}</span>{detailsButton(product)}</div>
      </div>
    </article>)}</div>;
}

function ProductDetails({ product, close, busy, onStatusChange }: {
  product: CatalogueProduct; close: () => void; busy: boolean; onStatusChange?: () => void;
}) {
  const details = [
    ["SKU", product.sku], ["Brand", product.brand], ["Manufacturer", product.manufacturer],
    ["Category", product.category], ["Collection", product.collection], ["Material", product.material_type],
    ["Finish", product.finish_color], ["Colour", product.catalogue_attributes.colour],
    ["Dimensions", product.catalogue_attributes.dimensions], ["Updated", date(product.updated_at)],
  ].filter(([, value]) => value);
  return <aside id="catalogue-product-details" aria-label="Product details" className="min-w-0">
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <Badge>{statusLabel(product.status)}</Badge>
        <h2 className="mt-2 break-words text-xl font-semibold tracking-tight">{product.name}</h2>
      </div>
      <Button size="icon" variant="ghost" aria-label="Close product details" onClick={close}><X size={18} /></Button>
    </div>
    {product.assets[0]?.url ? <div className="mb-4 aspect-[4/3] max-h-72 overflow-hidden rounded-control bg-surface-card"><ProductImage url={product.assets[0].url} /></div> : null}
    <dl className="grid grid-cols-2 gap-4 border-t border-hairline pt-4 text-sm">
      {details.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-muted">{label}</dt><dd className="mt-1 break-words">{value}</dd></div>)}
    </dl>
    {product.description ? <p className="mt-4 whitespace-pre-wrap break-words border-t border-hairline pt-4 text-sm text-body">{product.description}</p> : null}
    {product.catalogue_attributes.specifications ? <details className="mt-4 border-t border-hairline pt-4 text-sm"><summary className="cursor-pointer font-semibold">Specifications</summary><p className="mt-2 whitespace-pre-wrap break-words text-body">{product.catalogue_attributes.specifications}</p></details> : null}
    {onStatusChange && <div className="mt-4 border-t border-hairline pt-4">
      <Button size="sm" variant="outline" loading={busy} onClick={onStatusChange}>{product.status === "active" ? "Archive" : "Restore"}</Button>
    </div>}
  </aside>;
}
