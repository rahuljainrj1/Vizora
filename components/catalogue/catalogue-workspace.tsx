"use client";

/* eslint-disable @next/next/no-img-element -- Existing product images use private signed URLs. */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Grid2X2, ImageIcon, List, Plus, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useWorkspaceRole } from "@/components/app/workspace-role-context";
import { apiFetch } from "@/lib/client-api";
import { useInvalidateWorkspaceQueries } from "@/lib/queries";
import type { CatalogueJob, CatalogueProduct, ProductPage, ReviewCandidate } from "@/lib/catalogue/types";
import { UploadDialog } from "./upload-dialog";
import { ReviewDialog, catalogueAction } from "./review-dialog";

const endpoint = "/api/catalogue";
const size = 24;
const date = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: "medium" });
const statusLabel = (status: string) => status.replaceAll("_", " ").replace(/^./, letter => letter.toUpperCase());
function useCatalogue<T>(view: string, params: Record<string, string> = {}, enabled = true) {
  const query = new URLSearchParams({ view, ...Object.fromEntries(Object.entries(params).filter(([, value]) => value)) });
  return useQuery({
    queryKey: ["product-catalogue", query.toString()],
    queryFn: ({ signal }) => apiFetch<T>(endpoint + "?" + query, { signal }),
    refetchInterval: view === "jobs" || view === "metrics" ? 4000 : false,
    enabled,
  });
}

export function CatalogueWorkspace({ initialTab }: { initialTab: "products" | "review" }) {
  const { isOwner } = useWorkspaceRole();
  const queryClient = useQueryClient();
  const invalidateExisting = useInvalidateWorkspaceQueries();
  const [tab, setTab] = useState<string>(initialTab);
  const [layout, setLayout] = useState("table");
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [material, setMaterial] = useState("");
  const [status, setStatus] = useState("active");
  const [reviewStatus, setReviewStatus] = useState("pending_review");
  const [document, setDocument] = useState<CatalogueJob | null>(null);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [reviewing, setReviewing] = useState<ReviewCandidate | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const metrics = useCatalogue<{ total: number; active: number; draft: number; pending: number }>("metrics");
  const products = useCatalogue<ProductPage>("products", { search, category, brand, material, status, offset: String(offset) }, tab === "products");
  const jobs = useCatalogue<{ jobs: CatalogueJob[]; count: number }>("jobs", { offset: String(offset) }, tab === "documents");
  const review = useCatalogue<{ candidates: ReviewCandidate[]; count: number }>("review",
    { document: document?.document_id ?? "", status: reviewStatus, offset: String(offset) }, tab === "review");
  const activeProduct = products.data?.products.find(product => product.id === activeProductId);
  const current = tab === "products" ? products : tab === "documents" ? jobs : review;
  const count = current.data?.count ?? 0;
  const migrationPending = /column products\.[a-z_]+ does not exist|catalogue_candidates.*schema cache|ingestion_jobs.*schema cache/i
    .test(current.error?.message ?? "");

  function go(next: string) {
    setTab(next);
    setActiveProductId(null);
    setOffset(0);
    setSelected([]);
    setActionError("");
    setMessage("");
    setDocument(null);
  }
  function invalidate(refreshExisting = false) {
    void queryClient.invalidateQueries({ queryKey: ["product-catalogue"] });
    if (refreshExisting) void invalidateExisting();
  }
  async function act(payload: object, success: string) {
    setBusy(true);
    setMessage("");
    setActionError("");
    try {
      await catalogueAction(payload);
      setSelected([]);
      setMessage(success);
      invalidate(true);
    } catch (failure) {
      setActionError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap justify-end gap-2">
      {isOwner ? <Button variant="outline" asChild><Link href="/products/manage?add=1"><Plus size={16} /> Add Product</Link></Button> : null}
      <Button onClick={() => setUploading(true)}><Upload size={16} /> Upload Catalogue</Button>
    </div>
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {([[ "Total products", "total" ], [ "Active products", "active" ], [ "Draft products", "draft" ], [ "Pending review", "pending" ]] as const).map(([label, key]) =>
        <div key={key} className="border border-hairline bg-surface-soft p-4">
          <dt className="text-sm text-body">{label}</dt><dd className="mt-1 text-2xl font-semibold tabular-nums">{metrics.data?.[key] ?? "—"}</dd>
        </div>)}
    </dl>
    <nav className="flex flex-wrap items-center gap-2 border-b border-hairline pb-2" aria-label="Catalogue sections">
      {Object.entries({ products: "Products", documents: "Uploaded documents", review: "Review queue" }).map(([key, label]) =>
        <Button key={key} aria-pressed={tab === key} variant={tab === key ? "outline" : "ghost"} onClick={() => go(key)}>{label}</Button>)}
      {isOwner ? <Link href="/products/manage" className="ml-auto px-2 py-2 text-sm text-body underline">Manage products</Link> : null}
    </nav>
    {message ? <p role="status" className="border border-hairline bg-surface-soft p-3 text-sm">{message}</p> : null}
    {actionError || current.error ? <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">{actionError || (migrationPending ? "Catalogue setup is pending. Apply the database migration to load this view." : current.error?.message)}</p> : null}
    {tab === "products" ? <>
      <div className="grid items-end gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(180px,1.7fr)_1fr_1fr_1fr_1fr_auto]">
        <label className="grid gap-1 text-xs font-semibold">Search
          <Input maxLength={120} value={search} placeholder="Name, SKU, brand or finish" onChange={event => { setSearch(event.target.value); setOffset(0); }} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Category
          <Select aria-label="Category" value={category} onChange={event => { setCategory(event.target.value); setOffset(0); }}>
            <option value="">All categories</option>{products.data?.categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </Select>
        </label>
        <label className="grid gap-1 text-xs font-semibold">Brand
          <Input value={brand} maxLength={500} placeholder="All brands" onChange={event => { setBrand(event.target.value); setOffset(0); }} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Material type
          <Input value={material} maxLength={500} placeholder="All materials" onChange={event => { setMaterial(event.target.value); setOffset(0); }} />
        </label>
        <label className="grid gap-1 text-xs font-semibold">Product status
          <Select aria-label="Product status" value={status} onChange={event => { setStatus(event.target.value); setOffset(0); }}>
            <option value="active">Active</option><option value="archived">Archived</option><option value="">All published</option>
          </Select>
        </label>
        <div className="flex gap-1" role="group" aria-label="Product layout">
          <Button size="icon" variant={layout === "grid" ? "outline" : "ghost"} aria-label="Grid view" aria-pressed={layout === "grid"} onClick={() => setLayout("grid")}><Grid2X2 size={17} /></Button>
          <Button size="icon" variant={layout === "table" ? "outline" : "ghost"} aria-label="Table view" aria-pressed={layout === "table"} onClick={() => setLayout("table")}><List size={17} /></Button>
        </div>
      </div>
      {products.data && !products.data.products.length ? <Empty title={search || category || brand || material || status === "archived" ? "No matching products" : "No active products yet"}>
        <p>{search || category || brand || material || status === "archived" ? "Change your search or filters to see more results." : "Upload a manufacturer PDF or add a product to start your showroom catalogue."}</p>
        {!search && !category && !brand && !material && status === "active" ? <Button className="mt-4" onClick={() => setUploading(true)}>Upload Catalogue</Button> : null}
      </Empty> : null}
      {products.data?.products.length ? (
        <div className={activeProduct ? "grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]" : ""}>
          <section aria-label="Product list" className="min-w-0 lg:col-start-1 lg:row-start-1">
            <ProductResults products={products.data.products} layout={layout} busy={busy} isOwner={isOwner}
              activeId={activeProduct?.id} select={id => setActiveProductId(current => current === id ? null : id)}
              change={product => void act({ id: product.id, action: product.status === "active" ? "archive" : "restore" }, product.status === "active" ? "Product archived." : "Product restored.")} />
          </section>
          {activeProduct ? <ProductDetails product={activeProduct} close={() => setActiveProductId(null)} /> : null}
        </div>
      ) : null}
    </> : null}
    {tab === "documents" ? <>
      {jobs.data && !jobs.data.jobs.length ? <Empty title="No uploaded documents"><p>Upload a PDF to create an extraction job.</p></Empty> : null}
      <div className="grid gap-2">{jobs.data?.jobs.map(job => <article key={job.id} className="flex flex-wrap items-center justify-between gap-4 border border-hairline bg-surface-soft p-4">
        <div className="min-w-0">
          <h3 className="break-all font-semibold">{job.catalog_documents.hints.catalogueName || job.catalog_documents.name}</h3>
          {job.catalog_documents.hints.catalogueName ? <p className="break-all text-sm text-body">{job.catalog_documents.name}</p> : null}
          <p className="mt-1 text-xs text-muted">{Math.max(1, Math.round(job.catalog_documents.file_size / 1024))} KB · {date(job.catalog_documents.created_at)}{job.catalog_documents.page_count ? ` · ${job.catalog_documents.page_count} pages` : ""}</p>
          {job.error_message ? <p className="mt-1 text-sm text-red-700">{job.error_message}</p> : null}
          {job.status === "processing" ? <progress className="mt-2 w-full" aria-label="Extraction progress" max={100} value={job.progress} /> : null}
        </div>
        <div className="flex items-center gap-2">
          <Badge>{statusLabel(job.status)}</Badge>
          {job.status === "failed" ? <Button variant="outline" size="sm" disabled={busy} onClick={() => void act({ action: "retry", id: job.id }, "Document queued for retry.")}>Retry</Button> : null}
          {job.status === "review_required" ? <Button variant="outline" size="sm" onClick={() => { go("review"); setReviewStatus("pending_review"); setDocument(job); }}>Review products</Button> : null}
        </div>
      </article>)}</div>
    </> : null}
    {tab === "review" ? <>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-xs font-semibold">Review status
          <Select aria-label="Review status" value={reviewStatus} onChange={event => { setReviewStatus(event.target.value); setOffset(0); setSelected([]); }}>
            <option value="pending_review">Pending review</option><option value="draft">Draft</option><option value="rejected">Rejected</option>
          </Select>
        </label>
        {document ? <Button variant="outline" onClick={() => { setDocument(null); setOffset(0); setSelected([]); }}>Clear {document.catalog_documents.name} filter</Button> : null}
        {selected.length ? <Button disabled={busy} onClick={() => void act({ action: "approve", ids: selected }, "Selected products approved.")}>Approve selected ({selected.length})</Button> : null}
      </div>
      {review.data && !review.data.candidates.length ? <Empty title="No products in this queue"><p>Extracted candidates appear here when a document is ready for review.</p></Empty> : null}
      <div className="space-y-2">{review.data?.candidates.map(candidate => <article key={candidate.id} className="flex flex-wrap items-center gap-3 border border-hairline bg-surface-soft p-3">
        {candidate.status !== "rejected" ? <input type="checkbox" aria-label={`Select ${candidate.fields.name || candidate.fields.sku || "unnamed candidate"}`} checked={selected.includes(candidate.id)} disabled={!candidate.fields.name || busy}
          onChange={event => setSelected(previous => event.target.checked ? [...previous, candidate.id] : previous.filter(id => id !== candidate.id))} /> : null}
        <div className="size-12 shrink-0"><ProductImage url={candidate.imageUrl} /></div>
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-semibold">{candidate.fields.name || "Unnamed product"}</p>
          <p className="break-all text-xs text-muted">{candidate.fields.sku || "Missing SKU"} · {candidate.documentName} · Page {candidate.source_page}</p>
          {candidate.duplicates.length ? <p className="mt-1 text-xs font-medium text-amber-800">Possible duplicate</p> : null}
          {candidate.decision ? <p className="mt-1 text-xs text-muted">{statusLabel(candidate.decision)}</p> : null}
        </div>
        <Button variant="outline" size="sm" onClick={() => setReviewing(candidate)}>{candidate.status === "rejected" ? "View evidence" : "Review"}</Button>
      </article>)}</div>
    </> : null}
    {current.isPending ? <p role="status" className="text-sm text-muted">Loading…</p> : null}
    {count > size || offset > 0 ? <div className="flex items-center justify-end gap-3 text-sm">
      <Button variant="outline" size="sm" disabled={!offset || busy} onClick={() => { setOffset(Math.max(0, offset - size)); setSelected([]); }}>Previous</Button>
      <span>Page {Math.floor(offset / size) + 1}</span>
      <Button variant="outline" size="sm" disabled={offset + size >= count || busy} onClick={() => { setOffset(offset + size); setSelected([]); }}>Next</Button>
    </div> : null}
    {uploading ? <UploadDialog onClose={() => setUploading(false)} onQueued={() => { go("documents"); invalidate(); }} /> : null}
    {reviewing ? <ReviewDialog candidate={reviewing} onClose={() => setReviewing(null)} onChange={() => { setSelected([]); invalidate(true); }} /> : null}
  </div>;
}

function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="border border-dashed border-hairline-strong bg-surface-soft px-5 py-10 text-center">
    <h3 className="mb-2 font-semibold">{title}</h3><div className="text-sm text-body">{children}</div>
  </div>;
}

function ProductImage({ url }: { url?: string | null }) {
  return url ? <img src={url} alt="" loading="lazy" className="h-full w-full object-contain" />
    : <div className="grid h-full w-full place-items-center bg-surface-card text-muted" aria-label="No image"><ImageIcon size={20} /></div>;
}

function ProductResults({ products, layout, busy, isOwner, activeId, select, change }: {
  products: CatalogueProduct[]; layout: string; busy: boolean; isOwner: boolean; activeId?: string; select: (id: string) => void; change: (product: CatalogueProduct) => void;
}) {
  const attributes = (product: CatalogueProduct) => [product.brand || product.manufacturer, product.category,
    [product.material_type, product.finish_color, product.catalogue_attributes.colour].filter(Boolean).join(" / ")];
  const action = (product: CatalogueProduct) => isOwner ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => change(product)}>
    {product.status === "active" ? "Archive" : "Restore"}</Button> : null;
  const nameButton = (product: CatalogueProduct) => (
    <button type="button" aria-expanded={activeId === product.id} aria-controls={activeId === product.id ? "catalogue-product-details" : undefined}
      onClick={() => select(product.id)} className="break-words text-left font-semibold text-ink hover:text-accent focus-visible:outline-2 focus-visible:outline-accent">
      {product.name}
    </button>
  );
  if (layout === "table") return <div className="overflow-x-auto border border-hairline bg-surface-soft">
    <table className={activeId ? "w-full min-w-[410px] text-left text-sm" : "w-full min-w-[780px] text-left text-sm"}>
      <thead className="bg-surface-card"><tr>{(activeId ? ["Product", "SKU", "Status", "Actions"] : ["Product", "SKU", "Brand", "Category", "Material / finish", "Status", "Updated", "Actions"]).map(label =>
        <th scope="col" className="p-3" key={label}>{label}</th>)}</tr></thead>
      <tbody>{products.map(product => <tr key={product.id} className={activeId === product.id ? "border-t border-hairline bg-accent-soft" : "border-t border-hairline"}>
        <th scope="row" className="p-3"><div className="flex items-center gap-2"><div className="size-10 shrink-0"><ProductImage url={product.assets[0]?.url} /></div>{nameButton(product)}</div></th>
        <td className="p-3">{product.sku}</td>
        {!activeId && attributes(product).map((attribute, index) => <td key={index} className="p-3">{attribute || "—"}</td>)}
        <td className="p-3"><Badge>{statusLabel(product.status)}</Badge></td>{!activeId ? <td className="p-3">{date(product.updated_at)}</td> : null}
        <td className="p-3">{action(product)}</td>
      </tr>)}</tbody>
    </table>
  </div>;
  return <div className={activeId ? "grid gap-3 sm:grid-cols-2" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"}>{products.map(product =>
    <article key={product.id} className={activeId === product.id ? "min-w-0 border border-accent bg-accent-soft" : "min-w-0 border border-hairline bg-surface-soft"}>
      <div className="aspect-[4/3] bg-surface-card"><ProductImage url={product.assets[0]?.url} /></div>
      <div className="space-y-2 p-3">
        <div className="flex items-start justify-between gap-2"><h3>{nameButton(product)}</h3><Badge>{statusLabel(product.status)}</Badge></div>
        <p className="break-all text-xs text-muted">{product.sku}</p>
        <p className="break-words text-sm text-body">{attributes(product).filter(Boolean).join(" · ") || "No product attributes"}</p>
        <div className="flex items-center justify-between border-t border-hairline pt-2"><span className="text-xs text-muted">{date(product.updated_at)}</span>{action(product)}</div>
      </div>
    </article>)}</div>;
}

function ProductDetails({ product, close }: { product: CatalogueProduct; close: () => void }) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.matchMedia("(max-width: 1023px)").matches) panel.current?.focus();
  }, [product.id]);
  const details = [
    ["SKU", product.sku], ["Brand", product.brand], ["Manufacturer", product.manufacturer],
    ["Category", product.category], ["Collection", product.collection], ["Material", product.material_type],
    ["Finish", product.finish_color], ["Colour", product.catalogue_attributes.colour],
    ["Dimensions", product.catalogue_attributes.dimensions], ["Updated", date(product.updated_at)],
  ].filter(([, value]) => value);
  return <aside ref={panel} tabIndex={-1} id="catalogue-product-details" aria-label="Product details" className="scroll-mt-20 row-start-1 min-w-0 rounded-panel border border-hairline bg-surface-soft p-4 lg:sticky lg:top-20 lg:col-start-2 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <Badge>{statusLabel(product.status)}</Badge>
        <h2 className="mt-2 break-words text-lg font-semibold">{product.name}</h2>
      </div>
      <Button size="icon" variant="ghost" aria-label="Close product details" onClick={close}><X size={18} /></Button>
    </div>
    {product.assets[0]?.url ? <div className="mb-4 aspect-[4/3] overflow-hidden rounded-control bg-surface-card"><ProductImage url={product.assets[0].url} /></div> : null}
    <dl className="grid grid-cols-2 gap-3 border-t border-hairline pt-4 text-sm">
      {details.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-muted">{label}</dt><dd className="mt-1 break-words">{value}</dd></div>)}
    </dl>
    {product.description ? <p className="mt-4 whitespace-pre-wrap break-words border-t border-hairline pt-4 text-sm text-body">{product.description}</p> : null}
    {product.catalogue_attributes.specifications ? <details className="mt-4 border-t border-hairline pt-4 text-sm"><summary className="cursor-pointer font-semibold">Specifications</summary><p className="mt-2 whitespace-pre-wrap break-words text-body">{product.catalogue_attributes.specifications}</p></details> : null}
  </aside>;
}
