"use client";

/* eslint-disable @next/next/no-img-element */

import { KitchenPlanner } from "./kitchen-planner";
import { kitchenViews, kitchenQuantities, kitchenRole, linkedIds, type KitchenPart } from "@/lib/kitchen-plan";
import { layoutLabel, type KitchenDesign } from "../design-studio/designs";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { buttonVariants } from "@/components/ui/button";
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
import { useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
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
import { useWorkspaceRole } from "@/components/app/workspace-role-context";
import { apiFetch } from "@/lib/client-api";
import { useBootstrapQuery, useInvalidateWorkspaceQueries } from "@/lib/queries";
import { sessionCreateSchema } from "@/lib/schemas/session";
import { finishSwatch } from "@/lib/rail-appearance";
import { RailPreview } from "./rail-preview";
import { RailingPlanner, withParts } from "./railing-planner";
import { roomRailStyle, quantity, planSchema, totals, type Plan } from "@/lib/railing-plan";
import { railingPrice, railGroup, rateSummary } from "@/lib/catalogue/railing.mjs";
import type { BootstrapData, Catalog, CustomerSession, ProductWithImages } from "@/lib/types";
import { cn } from "@/lib/utils";


const compactButton = buttonVariants({ variant: "ghost", size: "compact" });
const btnAccent = buttonVariants({ variant: "warm", size: "compact" });
const btnSecondary = buttonVariants({ variant: "outline", size: "compact" });
const btnChip = buttonVariants({ variant: "chip", size: "chip" });
const card = "vizora-panel";
const cardShadow = "shadow-[0_4px_16px_rgba(17,17,17,0.03)]";
const sectionLabel = "vizora-section-label";
const gutter = "vizora-page-gutter";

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
    <div
      className="flex vizora-workspace-height min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--bg-page)] text-reading text-[var(--ink-dashboard)]">
      {children}
    </div>
  );
}

type StudioProps = { kitchen?:KitchenDesign;previewRoom?: (plan:Plan)=>void; studioPlan?: Plan; exitStudioPlan?: ()=>void};
export function SessionCreateWorkspace({ initialCatalogId, kitchen, studioPlan, exitStudioPlan, previewRoom }: StudioProps & { initialCatalogId?: string } = {}) {
  const { data = null, error: loadError, isLoading, refetch } = useBootstrapQuery();
  const error =
    loadError instanceof Error ? loadError.message : loadError ? "Load failed" : null;

  if (!initialCatalogId) {
    return <SessionCreateForm kitchen={kitchen} studioPlan={studioPlan} previewRoom={previewRoom} exitStudioPlan={exitStudioPlan} data={data ?? { products: [], catalogs: [] }} loading={!data}
      loadError={error} retry={() => void refetch()} />;
  }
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

function SessionCreateForm({ data, kitchen, initialCatalog, loading, loadError, retry, studioPlan, exitStudioPlan, previewRoom }: StudioProps & {
  data: Pick<BootstrapData, "products" | "catalogs">;
  initialCatalog?: Catalog;
  loading?: boolean;
  loadError?: string | null;
  retry?: () => void;
}) {
  const { isOwner } = useWorkspaceRole();
  const invalidateWorkspaceQueries = useInvalidateWorkspaceQueries();
  const { pushToast } = useToast();
  const { copy, copiedKey } = useCopyToClipboard();
  const [actionError, setActionError] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const views=useMemo(()=>kitchen?kitchenViews(kitchen):[],[kitchen]);
  const [previousView,setPreviousView]=useState(0);
  const [details,setDetails]=useState<Record<string,KitchenPart>>({});
  const [installation,setInstallation]=useState(false);
  const [title, setTitle] = useState(kitchen?.name || initialCatalog?.cover_title || initialCatalog?.title || "Showroom follow-up");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [assignedSalesperson, setAssignedSalesperson] = useState("");
  const [catalogId, setCatalogId] = useState(initialCatalog?.id ?? "");
  const [query, setQuery] = useState("");
  const [picking, setPicking] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const [selection, setSelectedIds] = useState<string[] | null>(() => {
    if (kitchen) return linkedIds([views[0]]);
    if (studioPlan) return [];
    if (initialCatalog) {
      const availableIds = new Set(data.products.map(product => product.id));
      return catalogProductIds(initialCatalog).filter(id => availableIds.has(id)&&(!/kitchen/i.test(initialCatalog.title+" "+initialCatalog.cover_title)||!railGroup(data.products.find(p=>p.id===id)!)));
    }
    return null;
  });
  const selectedIds = useMemo(() => selection ?? data.products.filter(product => product.featured)
    .map(product => product.id), [selection, data.products]);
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
  const quantities=kitchenQuantities(kitchen?.layout??"straight",kitchen?.room);
  const parts:KitchenPart[]=kitchen?selectedProducts.map(product=>{
    const role=kitchenRole(views[0],product.id);
    const inferred=role!=="Other"?role:/worktop|countertop/i.test(product.category?.name??"")?"Worktop":/cabinet/i.test(product.category?.name??"")?"Cabinet":/hardware|hinge|handle/i.test(product.category?.name??"")?"Hardware":/backsplash/i.test(product.category?.name??"")?"Backsplash":"Other";
    return details[product.id]??{id:product.id,role:inferred,quantity:quantities[inferred]?String(quantities[inferred]):"",unit:inferred==="Hardware"?"Set":inferred==="Cabinet"||inferred==="Other"?"Each":"Square metre"};
  }):[];
  const [measurements, setMeasurements] = useState<Plan | null>(studioPlan ?? null);
  const [preview,setPreview] = useState(!!studioPlan);
  const plan = measurements ? withParts(measurements, selectedProducts) : null;
  const visibleProducts = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return data.products.filter((product) => (!kitchen || !railGroup(product)) &&
      [product.sku, product.name, railGroup(product), product.category?.name, product.tags.join(" "), ...product.options.map(o => o.label)]
        .join(" ")
        .toLowerCase()
        .includes(normalized),
    );
  }, [data.products, query,kitchen]);

  function applyCatalog(nextCatalogId: string) {
    setCatalogId(nextCatalogId);
    const catalog = data.catalogs.find((item) => item.id === nextCatalogId);
    if (!catalog) return;
    const kitchens=kitchen||/kitchen/i.test(catalog.title+" "+catalog.cover_title);
    const ids=catalogProductIds(catalog).filter(id => productById.has(id)&&(!kitchens||!railGroup(productById.get(id)!)));
    setSelectedIds(kitchen?[...new Set([...selectedIds,...ids])]:ids);
    if(!title.trim()||title==="Showroom follow-up")setTitle(catalog.cover_title || catalog.title || title);
    setErrors((current) => ({ ...current, title: undefined, productIds: undefined }));
  }

  function toggleProduct(productId: string) {
    if(kitchen&&linkedIds([views[0]]).includes(productId))return;
    setSelectedIds(
      selectedIds.includes(productId)
        ? selectedIds.filter((id) => id !== productId)
        : [...selectedIds, productId],
    );
    setErrors((current) => ({ ...current, productIds: undefined }));
  }

  function selectVisibleProducts() {
    setSelectedIds([
      ...new Set([...selectedIds, ...visibleProducts.map((product) => product.id)]),
    ]);
    setErrors((current) => ({ ...current, productIds: undefined }));
  }

  function clearSelection() {
    setSelectedIds(kitchen?linkedIds([views[0]]):[]);
    setErrors((current) => ({ ...current, productIds: undefined }));
  }

  function openPicker(event: React.MouseEvent<HTMLButtonElement>) {
    opener.current = event.currentTarget;
    setPicking(true);
  }

  async function createSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || busy) return;
    if (plan && !planSchema.safeParse(plan).success) {
      setActionError("Check the railing plan. Enter positive lengths, openings smaller than each run and whole component counts. Limit the plan to 100 products.");
      return;
    }
    if(kitchen&&!new FormData(event.currentTarget).has("verifiedKitchen")){setActionError("Check the kitchen quantities and confirm the units before sharing.");return;}
    if(kitchen&&linkedIds([views[0]]).some(id=>!selectedProducts.some(p=>p.id===id))){
      setActionError("Restore the linked kitchen products or change the design before sharing.");return;
    }
    const parsed = sessionCreateSchema.safeParse({
      kitchenPreviews:kitchen?views.map(view=>[kitchen,...kitchen.options??[]].find(d=>
        d.preview&&d.layout!=="gallery"&&JSON.stringify(kitchenViews({...d,options:undefined})[0])===JSON.stringify(view)
      )?.preview??null):undefined,
      kitchenPlan:kitchen?{room:kitchen.room,views,parts,installation,previousView:previousView||undefined}:undefined,
      railingPlan: plan ?? undefined,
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
      if(parsed.error.issues.some(issue=>issue.path[0]==="kitchenPlan"))setActionError("Check kitchen quantities. Use whole numbers for items and sets, and up to three decimal places for measurements. Use one finish per SKU.");
      if (parsed.error.issues.some(issue => issue.path[0] === "railingPlan")) {
        setActionError("Check the selected products and finishes before saving this plan.");
      }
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
    setMeasurements(studioPlan ?? null);
    setPreview(!!studioPlan);
    setTitle(kitchen?.name??"Showroom follow-up");
    setDetails({});setInstallation(false);
    setCustomerName("");
    setCustomerEmail("");
    setCustomerPhone("");
    setAssignedSalesperson("");
    setCatalogId("");
    setQuery("");
    setPicking(false);
    setSelectedIds(
      kitchen ? linkedIds([views[0]]) : studioPlan ? [] : data.products.filter((product) => product.featured).map((product) => product.id),
    );
    setCreated(null);
  }

  const whatsAppText = created
    ? encodeURIComponent(`Here is your Vizora showroom session: ${created.url}`)
    : "";

  const fallbackNotice = created && plan && !created.session.railing_plan
    ? <p role="status" className="text-detail">Measurements saved with the session products. Check site dimensions before quoting.</p>
    : null;
  if (created && !created.url) {
    return (
      <Shell>
      {exitStudioPlan && <button type="button" className={cn(btnSecondary,"self-start m-2")} onClick={exitStudioPlan}>Back to 3D room</button>}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto grid w-full max-w-lg gap-3 p-4 sm:p-6">
            <section className={cn(card, cardShadow, "grid gap-3 p-5")}>
              <p className={sectionLabel}>Internal session</p>
              <h2 className="break-words text-h3 font-semibold leading-tight tracking-[-0.02em] text-[var(--ink-primary)]">{created.session.title}</h2>
              <p className="text-caption text-[var(--ink-secondary)]">Public access is unpublished. You can publish a customer link from session details.</p>
            </section>
            {fallbackNotice}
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
      {exitStudioPlan && <button type="button" className={cn(btnSecondary,"self-start m-2")} onClick={exitStudioPlan}>Back to 3D room</button>}
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto grid w-full max-w-lg gap-3 p-4 sm:p-6">
            {fallbackNotice}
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
      {exitStudioPlan && <button type="button" className={cn(btnSecondary,"self-start m-2")} onClick={exitStudioPlan}>Back to 3D room</button>}
      {preview && plan ? <div className="min-h-0 flex-1 overflow-auto">
        <div className={cn("mx-auto grid max-w-7xl items-start gap-5 pb-8 lg:grid-cols-2",gutter)}>
          <div className="grid min-w-0 gap-4 lg:sticky lg:top-0 lg:max-h-[80dvh] lg:overflow-auto">
            <h2 className="text-h2 font-semibold">Design Studio 2.0 · Railing plan</h2>
            {studioPlan && <p className="text-detail text-body">Check starting dimensions on site. This draft stays separate from later room edits.</p>}
            <button type="button" className={btnSecondary} onClick={()=>setPreview(false)}>Continue to session</button>
            {loadError ? <button onClick={retry}>Inventory unavailable. Retry</button> : loading ? "Loading inventory…" : null}
            {previewRoom && studioPlan && (roomRailStyle(plan,studioPlan) ?
              <div className="grid gap-1">
                <button type="button" className={btnSecondary} onClick={()=>previewRoom(plan)}>Preview system in 3D</button>
                <p className="text-caption">Shows the system on all railing edges using the room finish. Supplier hardware may differ. Undecided mounts keep the existing setting.</p>
              </div> : <p className="text-caption">The room layout differs from this plan. Review the measured runs in 3D below.</p>)}
            <RailReview plan={plan} products={selectedProducts}/>
          </div>
          <RailingPlanner plan={plan} change={value=>{setMeasurements(value); if(!value)setPreview(false)}} products={data.products}
              selected={selectedProducts} add={toggleProduct} openPicker={openPicker} />
        </div>
      </div> : <>
      <header className={cn("vizora-page-heading shrink-0 py-(--vizora-page-top)", gutter)}>
        <div>
          <h2 className="text-h1 font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">Create session</h2>
          <p className="mt-1 text-detail text-body">Pick products for a customer and share a session link.</p>
        </div>
        <Link href="/sessions" className={btnSecondary}>View sessions</Link>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className={cn("@container vizora-density-comfortable grid items-start gap-(--vizora-grid-gap) pb-(--vizora-page-bottom) desktop:grid-cols-[minmax(0,1fr)_19rem]", gutter)}>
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

          <form id="session-create-form" className="grid min-w-0 gap-(--vizora-field-gap)" noValidate onSubmit={createSession}>
            <section aria-labelledby="session-details-heading" className={cn(card, "p-4")}>
              <h3 id="session-details-heading" className={cn(sectionLabel, "mb-3")}>Session details</h3>
              <div className="vizora-form-grid">
                <FormField id="session-title" label="Project name" error={errors.title}>
                  <Input
                    id="session-title"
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
                </FormField>
                <FormField id="session-customer" label="Customer">
                  <Input id="session-customer" value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)} placeholder="e.g. Mehta family" />
                </FormField>
                <FormField id="session-customer-email" label="Customer email">
                  <Input id="session-customer-email" type="email" autoComplete="email" value={customerEmail}
                    onChange={event => setCustomerEmail(event.target.value)} placeholder="name@example.com" />
                </FormField>
                <FormField id="session-customer-phone" label="Customer phone">
                  <Input id="session-customer-phone" type="tel" autoComplete="tel" value={customerPhone}
                    onChange={event => setCustomerPhone(event.target.value)} placeholder="Phone number" />
                </FormField>
                <FormField id="session-salesperson" label="Assigned salesperson">
                  <Input id="session-salesperson" autoComplete="name" value={assignedSalesperson}
                    onChange={event => setAssignedSalesperson(event.target.value)} placeholder="Staff member" />
                </FormField>
                <FormField id="session-catalog" label="Start from catalog"
                  hint={kitchen?"Add compatible products to the current design.":"Choosing a catalog replaces the product selection."}>
                  <Select disabled={loading} id="session-catalog" value={catalogId}
                    onChange={(event) => applyCatalog(event.target.value)} aria-describedby="session-catalog-hint">
                    <option value="">No catalog selected</option>
                    {data.catalogs.map((catalog) => (
                      <option key={catalog.id} value={catalog.id}>
                        {catalog.cover_title || catalog.title}
                      </option>
                    ))}
                  </Select>
                </FormField>
              </div>
            </section>

            {plan && <button type="button" className={btnSecondary} onClick={()=>setPreview(true)}>Review railing in Design Studio 2.0</button>}
            {kitchen&&<section className="vizora-panel grid gap-2 p-4"><h3 className={sectionLabel}>Proposed kitchen</h3>
              <p>{layoutLabel(kitchen.layout)} · {views.length} design {views.length===1?"view":"views"}</p>
              <p className="text-detail">The active design is proposed for approval. Other views are for comparison. Add products below for illustration-only finishes. Change linked products in the editor.</p>
              {views.length>1&&<label className="text-detail">Previous proposal for revision comparison
                <Select value={previousView} onChange={e=>setPreviousView(Number(e.target.value))}>
                  <option value={0}>First proposal</option>
                  {views.slice(1).map((v,i)=><option key={i} value={i+1}>Alternative {i+1} · {layoutLabel(v.layout)} · {v.cabinet} / {v.worktop}</option>)}
                </Select></label>}
            </section>}
            {!kitchen&&<RailingPlanner plan={plan} change={setMeasurements} products={data.products}
              selected={selectedProducts} add={toggleProduct} openPicker={openPicker} />}
            {kitchen&&<KitchenPlanner quantities={quantities} parts={parts} products={selectedProducts} change={p=>setDetails({...details,[p.id]:p})} installation={installation} setInstallation={setInstallation}/> }

            <section aria-labelledby="session-product-heading" className={cn(card, "overflow-hidden")}>
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-rule)] px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <h3 id="session-product-heading" className={sectionLabel}>Products</h3>
                  <span className="inline-flex items-center rounded-3xl bg-[var(--status-neutral-bg)] px-[9px] py-0.5 text-caption font-semibold tabular-nums text-[var(--status-neutral-ink)]">
                    {selectedProducts.length} selected
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {selectedProducts.length > 0 && <button type="button" className={btnChip} onClick={clearSelection}>Clear all</button>}
                  {selectedProducts.length > 0 && <button type="button" className={btnSecondary} onClick={openPicker}><Plus aria-hidden="true" /> Add products</button>}
                </div>
              </div>

              {errors.productIds ? (
                <p id="session-products-error" role="alert" className="border-b border-[var(--border-rule)] bg-[var(--status-lost-bg)] px-4 py-2 text-caption text-[var(--status-lost-ink)]">{errors.productIds}</p>
              ) : null}

              {loading ? (
                <div className="p-4 text-detail" role="status">
                  {loadError ? <>Couldn’t load products. <button type="button" className={btnSecondary} onClick={retry}>Retry</button></>
                    : "Loading products… You can fill in the project details now."}
                </div>
              ) : selectedProducts.length ? (
                <ul className="grid divide-y divide-[var(--border-rule)] @2xl:grid-cols-2 @2xl:divide-y-0">
                  {selectedProducts.map((product) => (
                    <li key={product.id} className="flex min-w-0 items-center gap-3 border-[var(--border-rule)] px-4 py-2.5 @2xl:border-b @2xl:odd:border-r">
                      <ProductThumb product={product} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-caption font-semibold tabular-nums uppercase tracking-[0.08em] text-[var(--ink-muted)]">{product.sku}</p>
                        <p className="truncate text-caption font-semibold text-[var(--ink-primary)]">{product.name}</p>
                        <p className="break-words text-caption text-[var(--ink-secondary)]">{[railGroup(product) || product.finish_color || product.category?.name, rateSummary(product)].filter(Boolean).join(" · ") || "On request"}</p>
                      </div>
                      <button type="button" disabled={!!kitchen&&linkedIds([views[0]]).includes(product.id)} aria-label={`Remove ${product.name}`} onClick={() => toggleProduct(product.id)}
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-chip)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-focus-ring">
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-5 py-10 text-center">
                  <span className="mx-auto mb-3 grid size-10 place-items-center rounded-lg bg-[var(--bg-avatar)] text-[var(--ink-muted)]"><PackageOpen className="size-5" aria-hidden="true" /></span>
                  <p className="text-caption font-semibold text-[var(--ink-primary)]">{data.products.length ? "No products selected" : "No products yet"}</p>
                  <p className="mt-1 text-caption text-[var(--ink-muted)]">
                    {data.products.length ? "Add products to include in this customer session." : "Add products before creating a customer session."}
                  </p>
                  {data.products.length > 0 && <button type="button" className={cn(btnAccent, "mt-4")} onClick={openPicker}><Plus aria-hidden="true" /> Add products</button>}
                  {!data.products.length && isOwner && <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <Link href="/products/manage?add=1" className={btnAccent}><Plus aria-hidden="true" /> Add a product</Link>
                    <Link href="/catalogue?tab=documents&upload=1" className={btnSecondary}>Import a PDF</Link>
                  </div>}
                </div>
              )}
            </section>
          </form>

          <aside aria-label="Session summary" className="min-w-0 desktop:sticky desktop:top-0">
            <section className={cn(card, cardShadow, "grid min-w-0 gap-3 p-4")}>
              <h3 className={sectionLabel}>Summary</h3>
              <dl className="grid gap-2.5 border-t border-[var(--border-rule)] pt-3">
                <div className="min-w-0"><dt className="text-caption text-[var(--ink-muted)]">Project</dt><dd className="mt-0.5 break-words text-caption font-medium text-[var(--ink-primary)]">{title.trim() || "—"}</dd></div>
                <div className="min-w-0"><dt className="text-caption text-[var(--ink-muted)]">Customer</dt><dd className="mt-0.5 break-words text-caption font-medium text-[var(--ink-primary)]">{customerName.trim() || "—"}</dd></div>
                <div className="min-w-0"><dt className="text-caption text-[var(--ink-muted)]">Products</dt><dd className="mt-0.5 text-caption font-medium tabular-nums text-[var(--ink-primary)]">{selectedProducts.length}</dd></div>
                {plan && planSchema.safeParse(plan).success && <div>
                  <dt className="text-caption text-body">{plan.location} · {plan.system}</dt>
                  <dd className="text-detail font-semibold">{+totals(plan).metres.toFixed(4)} m / {+totals(plan).feet.toFixed(4)} ft</dd>
                </div>}
              </dl>
              <div className="grid gap-2 border-t border-[var(--border-rule)] pt-3">
                <button type="submit" value="publish" form="session-create-form" disabled={busy || loading}
                  className={cn(btnAccent, "w-full")} aria-describedby={describedBy}>
                  <QrCode aria-hidden="true" />
                  {busy ? "Creating…" : "Create and publish session"}
                </button>
                <button type="submit" form="session-create-form" value="internal" disabled={busy || loading} className={cn(btnSecondary, "w-full")}>
                  Create internal session
                </button>
              </div>
            </section>
          </aside>
        </div>
      </div>

      </>}
      <Sheet open={picking} onOpenChange={setPicking}>
        <SheetContent side="right"
          className="flex h-dvh w-full max-w-none flex-col gap-0 border-0 bg-[var(--bg-page)] p-0 text-reading text-[var(--ink-dashboard)] min-[481px]:w-[min(var(--vizora-detail-drawer-max),90vw)] sm:max-w-none"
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
              <span className="inline-flex items-center rounded-3xl bg-[var(--status-neutral-bg)] px-[9px] py-0.5 text-caption font-semibold tabular-nums text-[var(--status-neutral-ink)]">
                {selectedProducts.length} selected
              </span>
            </div>
            <SheetTitle className="mt-3 text-reading font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">Add products</SheetTitle>
            <SheetDescription className="mt-1 text-detail text-body">Search the catalogue and select products for this session.</SheetDescription>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-1 basis-40">
                <label htmlFor="session-product-search" className="sr-only">Search products</label>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--ink-muted)]" aria-hidden="true" />
                <Input id="session-product-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search products or SKU" className={"rounded-control pl-9"} />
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
                          <img src={image.public_url} alt="" loading="lazy" className="size-14 rounded-control object-cover" />
                        ) : (
                          <span className="grid size-14 place-items-center rounded-control bg-[var(--bg-avatar)] text-[var(--ink-muted)]">
                            <PackageOpen className="size-5" aria-hidden="true" />
                          </span>
                        )}
                        <span className="min-w-0">
                          <span className="block truncate text-caption font-semibold tabular-nums uppercase tracking-[0.08em] text-[var(--ink-muted)]">{product.sku}</span>
                          <span className="mt-0.5 block truncate text-caption font-semibold text-[var(--ink-primary)]">{product.name}</span>
                          <span className="mt-0.5 block break-words text-caption text-[var(--ink-secondary)]">{[railGroup(product) || product.finish_color || product.category?.name, rateSummary(product)].filter(Boolean).join(" · ") || "On request"}</span>
                        </span>
                        <span aria-hidden="true" className={cn("grid size-8 place-items-center rounded-control",
                          selected ? "bg-accent text-accent-foreground" : "text-muted")}>
                          {selected ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="px-5 py-12 text-center">
                <p className="text-caption font-semibold text-[var(--ink-primary)]">{data.products.length ? "No matching products" : "No products yet"}</p>
                <p className="mt-1 text-caption text-[var(--ink-muted)]">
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
            <p className="text-caption font-semibold uppercase tracking-[0.14em] text-[var(--status-won-ink)]">Session ready</p>
            <h2 className="mt-1 break-words text-h3 font-semibold leading-tight tracking-[-0.02em] text-[var(--ink-primary)]">{created.session.title}</h2>
            <p className="mt-1 text-caption text-[var(--ink-secondary)]">Scan, copy, or send the customer link.</p>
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
          <Textarea id="session-share-url" readOnly value={created.url} rows={3}
            className={"min-h-20 resize-none"} />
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
          <Link href="/sessions" className={cn(compactButton, "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]")}>View sessions</Link>
        </div>
      </div>
    </section>
  );
}

function ProductThumb({ product }: { product: ProductWithImages }) {
  const image = product.images.find((item) => item.is_primary) ?? product.images[0];
  if (!image) {
    return (
      <span className="grid size-11 shrink-0 place-items-center rounded-control bg-[var(--bg-avatar)] text-[var(--ink-muted)]">
        <PackageOpen className="size-4" aria-hidden="true" />
      </span>
    );
  }
  return <img src={image.public_url} alt="" loading="lazy" className="size-11 shrink-0 rounded-control object-cover" />;
}

function RailReview({plan, products}: {plan:Plan; products:ProductWithImages[]}) {
  if (!planSchema.safeParse(plan).success) return <p role="status">Check run lengths, openings and component counts to preview pricing.</p>;
  const span = Math.max(...plan.runs.map(r=>Math.hypot(+r.length,+r.rise)));
  const subtotals = new Map<string,number>();
  let pending = 0;
  const rows = products.map((product,i)=>{
    const part = plan.parts[i];
    const amount = quantity(plan,part);
    const {variant,rate,cents} = railingPrice(product,part,amount);
    if (amount && cents !== null && rate) subtotals.set(rate.currency,(subtotals.get(rate.currency)??0)+cents);
    else if (amount) pending++;
    return <li key={product.id} className="flex items-center gap-3 py-2">
      <ProductThumb product={product}/>
      <div className="min-w-0 break-words">
        <strong>{product.name}</strong> · {product.sku}
        <p>{variant?.label}</p>
        <p>{amount ? amount+" · "+part.basis : "Reference only"} {amount && (cents===null || !rate ? "· Check finish or rate" : "· "+formatPrice(cents,rate.currency))}</p>
      </div>
    </li>;
  });
  function formatPrice(cents:number,currency:string) {
    return new Intl.NumberFormat("en-IN",{style:"currency",currency}).format(cents/100);
  }
  return <section className="vizora-panel grid min-w-0 gap-3 p-4 text-detail" aria-label="Measured railing review">
    <h3 className="font-semibold">{plan.location} · {plan.system} · {plan.mount}</h3>
    <RailPreview plan={plan} lines={products.map((product,i)=>{
      const part=plan.parts[i];
      const option=product.options.find(o=>o.id===part.variant);
      return {name:product.name,sku:product.sku,basis:part.basis,
        finish:option?.label ?? product.finish_color ?? "",swatch:finishSwatch(option?.finish_color ?? product.finish_color)};
    })}/>
    <p className="text-caption">Lengths include rise. Gaps show the deducted openings.</p>
    {plan.runs.map((run,i)=>{
      const length = Math.hypot(+run.length,+run.rise);
      return <div key={i} className="break-words">
        {run.label} · {+(length- +run.opening).toFixed(4)} {plan.unit} net
        <div className="my-1 h-3 rounded-sm bg-[var(--bg-avatar)]" style={{width:length/span*100+"%"}}>
          <div className="h-full rounded-sm bg-current" style={{width:(run.offset ? +run.offset : (length- +run.opening)/2)/length*100+"%",float:"left"}}/>
          <div className="h-full rounded-sm bg-current" style={{width:Math.max(0,length- +run.opening-(run.offset ? +run.offset : (length- +run.opening)/2))/length*100+"%",float:"right"}}/>
        </div>
      </div>;
    })}
    <strong>{+totals(plan).metres.toFixed(4)} m / {+totals(plan).feet.toFixed(4)} ft · {plan.ends} ends · {plan.corners} corners</strong>
    <div aria-live="polite" className="border-t border-hairline pt-3">
      {subtotals.size ? <strong>{pending ? "Partial subtotal" : "Priced components"} · {Array.from(subtotals,([currency,cents])=>formatPrice(cents,currency)).join(" + ")}</strong> : "Select a component with a matching supplier rate to see pricing."}
      {pending>0 && <p>Excluded pending a rate check · {pending}</p>}
      <p className="text-caption">Selected lines only. No room finishes, reference items or added taxes.</p>
    </div>
    <ul>{rows}</ul>
  </section>;
}
