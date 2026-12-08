"use client";

import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowUp, Check, ChevronDown, Ellipsis, Plus, Trash2 } from "lucide-react";
import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { EstimateDocuments } from "./estimate-documents";
import type { EstimateDocumentEntry } from "@/lib/estimates/document-service";
import { EstimateReconciliation } from "./estimate-reconciliation";
import type { EstimateReview } from "@/lib/estimates/selection";
import { OptionSelect } from "@/components/ui/option-select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ApiError, workspaceFetch } from "@/lib/client-api";
import {
  calculateEstimate, currencies, needsProductDetails, newEstimateLine, saveSchema, selectedSku, units,
  type Estimate, type EstimateLine, type Pricing, type ProductSnapshot, type Worksheet,
} from "@/lib/estimates/calculation";
import { cn } from "@/lib/utils";

type Props = {
  estimate: Estimate;
  vendorId: string;
  session: { title: string; customerName: string | null; status: "active" | "archived" };
  library: ProductSnapshot[];
  documents: EstimateDocumentEntry[];
  notes: { id: string; text: string; product?: string }[];
};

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
} as CSSProperties;

const btnBase =
  "inline-flex h-[34px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[30px] px-3.5 text-[12.5px] font-medium transition-[background-color,border-color] duration-150 motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5";
const btnAccent = `${btnBase} bg-[var(--accent-tan)] text-white hover:bg-[var(--accent-tan-hover)]`;
const btnSecondary = `${btnBase} border border-[var(--border-input)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-chip)]`;
const iconBtn =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-chip)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-focus-ring disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4";
const fieldControl =
  "w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-surface)] px-3 text-[13px] text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-tan)] disabled:bg-[var(--bg-chip)] disabled:opacity-70";
const input = `${fieldControl} h-8`;
const numericInput = `${input} px-2 text-right tabular-nums`;
const card = "rounded-[14px] border border-[var(--border-card)] bg-[var(--bg-surface)]";
const sectionLabel = "text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]";
const fieldClass = "grid min-w-0 gap-1.5 text-[11px] font-semibold text-[var(--ink-secondary)]";
const selectClass = "min-h-8 px-2";
const cell = "min-w-0 p-0 sm:px-3.5 sm:py-[9px] sm:align-middle";
const mobileLabel = "block text-[11px] text-[var(--ink-muted)] sm:hidden";
const th = "border-b border-[var(--border-rule)] bg-[var(--bg-chip)] px-3.5 py-[9px] text-[11px] font-semibold whitespace-nowrap text-[var(--ink-muted)] select-none";
const gutter = "px-6 max-[820px]:px-3.5";

const statusChips: Record<string, { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-[var(--status-neutral-bg)] text-[var(--status-neutral-ink)]" },
  shared: { label: "Sent", className: "bg-[var(--status-sent-bg)] text-[var(--status-sent-ink)]" },
  accepted: { label: "Accepted", className: "bg-[var(--status-won-bg)] text-[var(--status-won-ink)]" },
  rejected: { label: "Rejected", className: "bg-[var(--status-lost-bg)] text-[var(--status-lost-ink)]" },
  expired: { label: "Expired", className: "bg-[var(--status-lost-bg)] text-[var(--status-lost-ink)]" },
};

type LocalDraft = Worksheet & { version: number; saveId: string };
const subscribe = () => () => {};
const unitOptions = units.map((unit) => ({ value: unit, label: unit }));
const currencyOptions = currencies.map((currency) => ({ value: currency, label: currency }));
const discountOptions = [{ value: "percent", label: "Percentage" }, { value: "fixed", label: "Fixed amount" }];

function readDraft(key: string): LocalDraft | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const draft = JSON.parse(raw) as LocalDraft;
    return draft?.pricing && Array.isArray(draft.lines) && typeof draft.version === "number" &&
      typeof draft.saveId === "string" ? draft : null;
  } catch {
    return null;
  }
}

function jump(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

const positive = (value?: string | null) => {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0;
};

function Alert({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-lg border border-[#f0c8c8] bg-[var(--status-lost-bg)] px-3 py-2 text-xs text-[var(--status-lost-ink)]">{children}</p>;
}

function SectionHead({ n, title, hint, action }: { n: number; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-rule)] px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--bg-chip)] text-[11px] font-semibold tabular-nums text-[var(--ink-secondary)]">{n}</span>
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold text-[var(--ink-primary)]">{title}</h3>
          {hint && <p className="text-xs text-[var(--ink-muted)]">{hint}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

type StepState = "done" | "current" | "todo" | "optional";
type Step = { id: string; label: string; hint: string; state: StepState };

function Stepper({ steps }: { steps: Step[] }) {
  return (
    <nav aria-label="Estimate progress">
      <ol className="flex gap-2 overflow-x-auto pb-0.5">
        {steps.map((step, index) => (
          <li key={step.id} className="min-w-[9.5rem] flex-1">
            <button type="button" onClick={() => jump(step.id)} aria-current={step.state === "current" ? "step" : undefined}
              className={cn("flex w-full items-center gap-2.5 rounded-[12px] border bg-[var(--bg-surface)] p-2.5 text-left transition-colors duration-150 motion-reduce:transition-none hover:border-[var(--border-input)] focus-visible:outline-2 focus-visible:outline-focus-ring",
                step.state === "current" ? "border-[var(--accent-tan)] ring-1 ring-[var(--accent-tan)]" : "border-[var(--border-card)]")}>
              <span aria-hidden="true" className={cn("grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums",
                step.state === "done" ? "bg-[var(--status-won-bg)] text-[var(--status-won-ink)]"
                  : step.state === "current" ? "bg-[var(--accent-tan)] text-white"
                    : "bg-[var(--bg-chip)] text-[var(--ink-muted)]")}>
                {step.state === "done" ? <Check className="size-3.5" /> : index + 1}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-[var(--ink-primary)]">{step.label}</span>
                <span className="block truncate text-[11.5px] text-[var(--ink-muted)]">
                  <span className="sr-only">{step.state === "done" ? "Complete. " : step.state === "current" ? "Current step. " : ""}</span>{step.hint}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function EstimateWorksheet(props: Props) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return hydrated ? <WorksheetEditor {...props} /> : (
    <div style={vizoraTokens} className="min-h-[calc(100dvh-3.75rem)] bg-[var(--bg-page)] p-6 text-[13px] text-[var(--ink-secondary)]">
      <p role="status">Loading estimate…</p>
    </div>
  );
}

function WorksheetEditor({ estimate, vendorId, session, library, notes, documents }: Props) {
  const key = `vizora:estimate:v1:${vendorId}:${estimate.id}`;
  const path = `/sessions/${estimate.session_id}/estimates/${estimate.id}`;
  const [confirmed, setConfirmed] = useState(estimate);
  const [draft, setDraft] = useState(() => {
    const cached = readDraft(key);
    return cached?.saveId === estimate.last_save_id && cached.version + 1 === estimate.version ? null : cached;
  });
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const [storageFailed, setStorageFailed] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [signInRequired, setSignInRequired] = useState(false);
  const [expandedLine, setExpandedLine] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [review, setReview] = useState<EstimateReview | null>(null);
  const [openingReview, setOpeningReview] = useState(false);
  const [reviewFailure, setReviewFailure] = useState("");
  const reviewApi = `/api${path}/reconcile`;
  const busy = useRef(false);
  const reviewPanel = useRef<HTMLDivElement>(null);
  const stale = Boolean(draft && draft.version !== confirmed.version);
  const worksheet = stale ? confirmed.worksheet : draft ?? confirmed.worksheet;
  const { pricing, lines } = worksheet;
  const totals = draft && !stale ? calculateEstimate(worksheet) : confirmed.totals;
  const gaps = lines.filter((line) => needsProductDetails(line) || line.unitPrice === "").length;
  const partial = totals.lineTotals.includes(null);
  const matches = search.trim() ? library.filter(({ name, sku, variants }) =>
    [name, sku, ...variants.map((variant) => variant.sku)].some((value) =>
      value.toLowerCase().includes(search.trim().toLowerCase()))).slice(0, 12) : [];
  const locked = saving || stale || conflict || confirmed.status !== "draft";
  const readOnly = locked || openingReview;
  const frozen = readOnly || Boolean(review);
  const state = statusChips[confirmed.status] ?? { ...statusChips.draft, label: confirmed.status.charAt(0).toUpperCase() + confirmed.status.slice(1) };
  const reviewOpen = Boolean(review);

  // Derived progress — no new state, nothing here changes what gets saved.
  const itemsDone = lines.length > 0 && gaps === 0;
  const adjustmentsSet = positive(pricing.discountValue) || positive(pricing.taxRate);
  const notesSet = [pricing.notes, pricing.assumptions, pricing.customerNotes, pricing.customerAssumptions, pricing.customerExclusions, pricing.customerDecisions]
    .some((value) => Boolean(value?.trim()));
  const shareReady = !draft && !stale && lines.length > 0 && confirmed.totals.grandTotal !== null;
  const steps: Step[] = [
    { id: "step-items", label: "Line items", state: itemsDone ? "done" : "current",
      hint: !lines.length ? "Add a product or charge" : gaps ? `${gaps} need details or pricing` : `${lines.length} priced` },
    { id: "step-adjustments", label: "Discount & tax", state: adjustmentsSet ? "done" : "optional", hint: adjustmentsSet ? "Applied" : "Optional" },
    { id: "step-notes", label: "Notes & terms", state: notesSet ? "done" : "optional", hint: notesSet ? "Added" : "Optional" },
    { id: "step-share", label: "Review & share", state: shareReady ? "done" : itemsDone ? "current" : "todo",
      hint: shareReady ? "Ready for PDF" : draft ? "Save to continue" : !itemsDone ? "Finish line items first" : "Complete pricing" },
  ];

  useEffect(() => {
    if (reviewOpen) reviewPanel.current?.scrollIntoView({ behavior: "auto", block: "start" });
  }, [reviewOpen]);

  function store(next: LocalDraft | null, expected?: string) {
    try {
      if (next) window.localStorage.setItem(key, JSON.stringify(next));
      else if (!expected || readDraft(key)?.saveId === expected) window.localStorage.removeItem(key);
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
  }

  function edit(next: Worksheet) {
    const pending = { ...next, version: confirmed.version, saveId: crypto.randomUUID() };
    store(pending);
    setDraft(pending);
    setFailure("");
  }

  function changeLine(id: string, values: Partial<EstimateLine>) {
    edit({ pricing, lines: lines.map((line) => line.id === id ? { ...line, ...values } : line) });
  }

  function move(index: number, offset: number) {
    const next = [...lines];
    const [line] = next.splice(index, 1);
    next.splice(index + offset, 0, line);
    edit({ pricing, lines: next });
  }

  function changePricing(values: Partial<Pricing>) {
    edit({ lines, pricing: { ...pricing, ...values } });
  }

  function append(product: ProductSnapshot | null, name = "") {
    edit({ pricing, lines: [...lines, newEstimateLine(crypto.randomUUID(), product, name)] });
  }

  async function save() {
    if (!draft || locked || busy.current) return;
    const input = saveSchema.safeParse(draft);
    if (!input.success || totals.excessiveDiscount) {
      setFailure(input.success ? "Discount cannot exceed the subtotal and charges." : input.error.issues[0].message);
      return;
    }
    busy.current = true;
    setSaving(true);
    setFailure("");
    try {
      const saved = await workspaceFetch<Estimate>(vendorId, `/api${path}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.data),
      });
      setConfirmed(saved);
      setSignInRequired(false);
      store(null, draft.saveId);
      setDraft(null);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setConflict(true);
      if (error instanceof ApiError && error.status === 401) setSignInRequired(true);
      setFailure(error instanceof Error ? error.message : "The estimate could not be saved.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  function updateReview(next: EstimateReview) {
    setConfirmed(next.estimate);
    setReview(next);
  }

  async function openReview() {
    setOpeningReview(true);
    setReviewFailure("");
    try {
      updateReview(await workspaceFetch<EstimateReview>(vendorId, reviewApi));
    } catch (error) {
      setReviewFailure(error instanceof Error ? error.message : "Could not load the estimate review.");
    } finally {
      setOpeningReview(false);
    }
  }

  const formatMoney = (value: string | null) => value === null ? "—" : `${pricing.currency} ${value}`;

  return (
    <div style={vizoraTokens}
      className="flex h-[calc(100dvh-3.75rem)] min-h-0 flex-col overflow-hidden bg-[var(--bg-page)] text-[13px] leading-[1.45] text-[var(--ink-dashboard)]">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className={cn("mx-auto grid w-full max-w-[1440px] gap-4 pt-5 pb-6 max-[820px]:pt-4", gutter)}>
          <header className="grid gap-3">
            <Link href={`/sessions?session=${estimate.session_id}${session.status === "archived" ? "&status=all" : ""}`}
              className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]">
              <ArrowLeft size={14} aria-hidden="true" /> Back to customer session
            </Link>
            <div className="min-w-0">
              <h2 className="text-xl leading-[1.25] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">Estimate EST-{estimate.estimate_number}</h2>
              <p className="mt-0.5 break-words text-[12.5px] text-[var(--ink-secondary)]">{session.customerName ?? "Customer name unavailable"} · {session.title}</p>
              <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-muted)]">
                <span>Revision {estimate.revision} · Created <time dateTime={estimate.created_at}>{new Date(estimate.created_at).toLocaleDateString()}</time></span>
                <span className={cn("inline-flex items-center rounded-3xl px-[9px] py-0.5 text-[11px] font-semibold whitespace-nowrap", state.className)}>{state.label}</span>
              </p>
            </div>
            {failure && <Alert>{failure}</Alert>}
            {storageFailed && <Alert>Browser recovery storage is unavailable. Save before leaving this page.</Alert>}
            {signInRequired && (
              <Link className="w-fit text-xs font-medium text-[var(--accent-tan)] underline hover:text-[var(--accent-tan-hover)]" href={`/login?next=${encodeURIComponent(path)}`}>
                Sign in to resume this estimate
              </Link>
            )}
            {conflict && <button type="button" className={cn(btnSecondary, "w-fit")} onClick={() => window.location.reload()}>Reload saved estimate</button>}
            {stale && draft && (
              <div className={cn(card, "grid gap-2 p-3 text-xs")}>
                <p>A newer version was saved. The worksheet shows that version. A browser draft is also available.</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={btnSecondary} disabled={confirmed.status !== "draft"} onClick={() => edit(draft)}>Restore browser draft</button>
                  <button type="button" className={btnSecondary} onClick={() => { store(null, draft.saveId); setDraft(null); }}>Keep saved version</button>
                </div>
              </div>
            )}
          </header>

          <Stepper steps={steps} />

          {review && <div ref={reviewPanel} className="scroll-mt-2"><EstimateReconciliation api={reviewApi} vendorId={vendorId} review={review}
            onReview={updateReview} onSaved={setConfirmed} onClose={() => setReview(null)} /></div>}

          <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
            <div className="grid min-w-0 gap-4">
              <fieldset disabled={frozen} className="m-0 grid min-w-0 gap-4 border-0 p-0">
                {/* Step 1. No overflow-hidden: the product search dropdown must escape this card. */}
                <section id="step-items" aria-label="Line items" className={cn(card, "min-w-0 scroll-mt-2")}>
                  <SectionHead n={1} title="Line items" hint="Add products from your library, then price each line." action={
                    <span className="text-xs tabular-nums text-[var(--ink-muted)]">
                      {lines.length} {lines.length === 1 ? "item" : "items"}{gaps > 0 && ` · ${gaps} need details or pricing`}
                    </span>} />
                  <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-rule)] px-4 py-3">
                    <div className="relative min-w-44 flex-1">
                      <input aria-label="Find a product in your library" type="search" value={search}
                        className={cn(fieldControl, "h-[30px] rounded-[20px] text-xs")}
                        onChange={(event) => setSearch(event.target.value)} placeholder="Add product by name or SKU" />
                      {search.trim() && (
                        <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-auto rounded-[12px] border border-[var(--border-card)] bg-[var(--bg-surface)] p-1 shadow-[0_12px_32px_rgba(17,17,17,0.08)]">
                          {!matches.length && <li className="p-2 text-xs text-[var(--ink-muted)]">No matching products.</li>}
                          {matches.map((product) => (
                            <li key={product.id}>
                              <button type="button" className="w-full rounded-lg px-3 py-2 text-left text-[13px] text-[var(--ink-primary)] hover:bg-[var(--bg-row-selected)] focus-visible:outline-2 focus-visible:outline-focus-ring"
                                onClick={() => { append(product); setSearch(""); }}>
                                <span className="sr-only">Add </span>{product.name}{product.sku && <span className="ml-2 text-xs tabular-nums text-[var(--ink-muted)]">{product.sku}</span>}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button type="button" className={btnSecondary} disabled={frozen}><Plus aria-hidden="true" /> Add charge <ChevronDown aria-hidden="true" /></button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => append(null, "Installation")}>Add Installation</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => append(null, "Delivery")}>Add Delivery</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => append(null)}>Add Manual Charge</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <table className="block w-full border-collapse text-left sm:table sm:table-fixed">
                    <thead className="hidden sm:table-header-group">
                      <tr>
                        <th scope="col" className={th}>Item</th>
                        <th scope="col" className={cn(th, "w-16 text-right")}>Qty</th>
                        <th scope="col" className={cn(th, "w-[140px]")}>Unit</th>
                        <th scope="col" className={cn(th, "w-[116px] text-right")}>Price · {pricing.currency}</th>
                        <th scope="col" className={cn(th, "w-24 text-right")}>Amount</th>
                        <th scope="col" className={cn(th, "w-12")}><span className="sr-only">Line details</span></th>
                      </tr>
                    </thead>
                    <tbody className="block sm:table-row-group">
                      {!lines.length && <tr className="block sm:table-row"><td colSpan={6} className="block px-5 py-12 text-center sm:table-cell">
                        <p className="text-[13px] font-semibold text-[var(--ink-primary)]">Start with your first item</p>
                        <p className="mx-auto mt-1 max-w-sm text-[12px] text-[var(--ink-muted)]">Search your product library above, or add a charge such as Installation or Delivery.</p>
                      </td></tr>}
                      {lines.map((line, index) => {
                        const number = index + 1;
                        const sku = selectedSku(line);
                        const needsDetails = needsProductDetails(line);
                        const open = expandedLine === line.id;
                        return (
                          <Fragment key={line.id}>
                            <tr className="grid grid-cols-[minmax(0,.65fr)_minmax(0,1.45fr)_minmax(0,1fr)] items-center gap-3 border-b border-[var(--border-rule)] p-3 transition-colors duration-[120ms] motion-reduce:transition-none hover:bg-[var(--bg-row-selected)] sm:table-row sm:p-0">
                              <td className={cn(cell, "col-span-3 whitespace-normal sm:pl-4")}>
                                {line.snapshot ? (
                                  <div className="grid gap-1">
                                    <p className="break-words font-semibold text-[var(--ink-primary)]">{line.snapshot.name}</p>
                                    {sku && <p className="break-all text-[11.5px] tabular-nums text-[var(--ink-muted)]">{sku}</p>}
                                    {line.snapshot.variants.length > 0 && (
                                      <OptionSelect label={`Finish for line ${number}`} className={`${selectClass} max-w-64`} value={line.variantId ?? ""}
                                        placeholder="Choose finish" disabled={frozen} options={[
                                          { value: "base", label: line.snapshot.finish || "Base product" },
                                          ...line.snapshot.variants.map(({ id, label, sku }) => ({ value: id, label: sku ? `${label} · ${sku}` : label })),
                                        ]} onValueChange={(variantId) => changeLine(line.id, { variantId, enteredSku: "", unitPrice: "" })} />
                                    )}
                                    {line.variantId && !selectedSku({ ...line, enteredSku: "" }) && (
                                      <input className={input} aria-label={`SKU for line ${number}`} placeholder="Enter SKU" value={line.enteredSku} maxLength={120}
                                        onChange={(event) => changeLine(line.id, { enteredSku: event.target.value, unitPrice: "" })} />
                                    )}
                                  </div>
                                ) : <input className={input} aria-label={`Charge name for line ${number}`} placeholder="Charge name" value={line.name} maxLength={300}
                                  onChange={(event) => changeLine(line.id, { name: event.target.value })} />}
                              </td>
                              <td className={cell}>
                                <span className={mobileLabel}>Qty</span>
                                <input className={numericInput} aria-label={`Quantity for line ${number}`} inputMode="decimal" value={line.quantity}
                                  onChange={(event) => changeLine(line.id, { quantity: event.target.value })} />
                              </td>
                              <td className={cell}>
                                <span className={mobileLabel}>Unit</span>
                                <OptionSelect label={`Unit for line ${number}`} className={selectClass} value={line.unit} options={unitOptions}
                                  disabled={frozen} onValueChange={(unit) => changeLine(line.id, { unit: unit as EstimateLine["unit"] })} />
                                {line.unit === "Custom" && <input className={cn(input, "mt-1")} aria-label={`Custom unit for line ${number}`}
                                  value={line.customUnit} maxLength={80} onChange={(event) => changeLine(line.id, { customUnit: event.target.value })} />}
                              </td>
                              <td className={cell}>
                                <span className={mobileLabel}>Price · {pricing.currency}</span>
                                <input className={numericInput} aria-label={`Unit price for line ${number}`} inputMode="decimal" value={line.unitPrice}
                                  disabled={needsDetails} placeholder={needsDetails ? "—" : "0.00"}
                                  onChange={(event) => changeLine(line.id, { unitPrice: event.target.value })} />
                              </td>
                              <td className={cn(cell, "col-span-2 text-[13px] font-semibold tabular-nums sm:text-right")}>
                                <span className={mobileLabel}>Amount</span>
                                {totals.lineTotals[index] ?? <span className="font-normal text-[var(--ink-muted)]">—</span>}
                              </td>
                              <td className={cn(cell, "justify-self-end sm:pr-3 sm:text-right")}>
                                <button type="button" className={iconBtn} aria-expanded={open} aria-label={`Details for line ${number}`}
                                  onClick={() => setExpandedLine(open ? null : line.id)}><Ellipsis aria-hidden="true" /></button>
                              </td>
                            </tr>
                            {open && (
                              <tr className="block border-b border-[var(--border-rule)] bg-[var(--bg-chip)] sm:table-row">
                                <td colSpan={6} className="block whitespace-normal p-3 sm:table-cell sm:px-4">
                                  {line.snapshot?.description && <p className="mb-2 text-xs text-[var(--ink-secondary)]">{line.snapshot.description}</p>}
                                  <div className="flex flex-wrap items-center gap-2">
                                    <input className={cn(input, "min-w-40 flex-1")} aria-label={`Notes for line ${number}`} placeholder="Line notes" value={line.notes} maxLength={4000}
                                      onChange={(event) => changeLine(line.id, { notes: event.target.value })} />
                                    <button type="button" className={iconBtn} aria-label={`Move line ${number} up`} disabled={!index}
                                      onClick={() => move(index, -1)}><ArrowUp aria-hidden="true" /></button>
                                    <button type="button" className={iconBtn} aria-label={`Move line ${number} down`} disabled={number === lines.length}
                                      onClick={() => move(index, 1)}><ArrowDown aria-hidden="true" /></button>
                                    <button type="button" className={cn(iconBtn, "hover:text-[var(--status-lost-ink)]")} aria-label={`Remove line ${number}`}
                                      onClick={() => edit({ pricing, lines: lines.filter(({ id }) => id !== line.id) })}><Trash2 aria-hidden="true" /></button>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </section>

                <section id="step-adjustments" aria-labelledby="estimate-adjustments" className={cn(card, "scroll-mt-2")}>
                  <SectionHead n={2} title="Discount & tax" hint="Optional. Applied after products and charges are totalled." />
                  <h3 id="estimate-adjustments" className="sr-only">Discount and tax</h3>
                  <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
                    <div className={fieldClass}>Currency
                      <OptionSelect label="Currency" className={selectClass} value={pricing.currency} options={currencyOptions}
                        disabled={frozen} onValueChange={(currency) => changePricing({ currency: currency as Pricing["currency"] })} />
                    </div>
                    <div className={fieldClass}>Discount type
                      <OptionSelect label="Discount type" className={selectClass} value={pricing.discountType} options={discountOptions}
                        disabled={frozen} onValueChange={(discountType) => changePricing({ discountType: discountType as Pricing["discountType"] })} />
                    </div>
                    <label className={fieldClass}>Discount ({pricing.discountType === "percent" ? "%" : pricing.currency})
                      <input className={numericInput} inputMode="decimal" value={pricing.discountValue} onChange={(event) => changePricing({ discountValue: event.target.value })} />
                    </label>
                    <label className={fieldClass}>Tax rate (%)
                      <input className={numericInput} inputMode="decimal" value={pricing.taxRate} onChange={(event) => changePricing({ taxRate: event.target.value })} />
                    </label>
                  </div>
                  {totals.excessiveDiscount && <p role="alert" className="border-t border-[var(--border-rule)] px-4 py-2 text-xs text-[var(--status-lost-ink)]">Discount exceeds the subtotal and charges.</p>}
                </section>

                <details id="step-notes" className={cn(card, "group scroll-mt-2")}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 focus-visible:outline-2 focus-visible:outline-focus-ring [&::-webkit-details-marker]:hidden">
                    <span className="flex items-center gap-3">
                      <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--bg-chip)] text-[11px] font-semibold text-[var(--ink-secondary)]">3</span>
                      <span>
                        <span className="block text-[13px] font-semibold text-[var(--ink-primary)]">Notes & terms</span>
                        <span className="block text-xs text-[var(--ink-muted)]">Optional.{notes.length ? ` ${notes.length} customer ${notes.length === 1 ? "note" : "notes"} from the session.` : " Customer-facing wording and internal notes."}</span>
                      </span>
                    </span>
                    <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-[var(--ink-muted)] transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="grid gap-5 border-t border-[var(--border-rule)] p-4">
                    {!!notes.length && <ul className="grid gap-2 rounded-[12px] bg-[var(--bg-chip)] p-3 text-[13px] text-[var(--ink-secondary)]">{notes.map(({ id, text, product }) => (
                      <li key={id} className="whitespace-pre-wrap break-words">{product && <strong className="text-[var(--ink-primary)]">{product} · </strong>}{text}</li>
                    ))}</ul>}
                    <div className="grid gap-3">
                      <p className={sectionLabel}>Shown to the customer</p>
                      {([
                        ["customerNotes", "Notes"],
                        ["customerAssumptions", "Pricing assumptions"],
                        ["customerExclusions", "Exclusions"],
                        ["customerDecisions", "Unresolved decisions"],
                      ] as const).map(([field, label]) => (
                        <label key={field} className={fieldClass}>Customer-facing {label.toLowerCase()}
                          <textarea className={cn(fieldControl, "min-h-20 py-2")} value={pricing[field] ?? ""} maxLength={4000}
                            onChange={(event) => changePricing({ [field]: event.target.value })} />
                        </label>
                      ))}
                    </div>
                    <div className="grid gap-3 border-t border-[var(--border-rule)] pt-4">
                      <p className={sectionLabel}>Internal only</p>
                      <label className={fieldClass}>Estimate notes (internal)
                        <textarea className={cn(fieldControl, "min-h-20 py-2")} value={pricing.notes} maxLength={4000} onChange={(event) => changePricing({ notes: event.target.value })} />
                      </label>
                      <label className={fieldClass}>Assumptions (internal)
                        <textarea className={cn(fieldControl, "min-h-20 py-2")} value={pricing.assumptions} maxLength={4000} onChange={(event) => changePricing({ assumptions: event.target.value })} />
                      </label>
                    </div>
                  </div>
                </details>
              </fieldset>

              <section id="step-share" aria-labelledby="estimate-share" className={cn(card, "scroll-mt-2")}>
                <SectionHead n={4} title="Review & share" hint="Save your changes, check for catalogue updates, then generate the customer PDF." action={
                  <button type="button" className={btnSecondary} aria-label="Review estimate changes"
                    disabled={Boolean(draft || review || saving || openingReview)}
                    title={draft ? "Save worksheet edits before reviewing changes" : undefined}
                    onClick={() => void openReview()}>
                    {openingReview ? "Opening…" : <><span className="sm:hidden">Review changes</span><span className="hidden sm:inline">Review estimate changes</span></>}
                  </button>} />
                <h3 id="estimate-share" className="sr-only">Review and share</h3>
                <div className="grid gap-3 p-4">
                  {reviewFailure && <Alert>{reviewFailure}</Alert>}
                  <EstimateDocuments
                    path={`/api${path}/documents`}
                    vendorId={vendorId}
                    version={confirmed.version}
                    documents={documents}
                    blocked={draft || saving || review || openingReview || conflict
                      ? "Save changes and finish any open review before generating a PDF."
                      : confirmed.totals.grandTotal === null
                        ? "Complete pricing and product details before generating a PDF."
                        : undefined}
                  />
                </div>
              </section>
            </div>

            <aside aria-labelledby="estimate-summary" className={cn(card, "grid min-w-0 gap-4 p-4 shadow-[0_4px_16px_rgba(17,17,17,0.03)] xl:sticky xl:top-0")}>
              <h3 id="estimate-summary" className={sectionLabel}>Summary</h3>
              <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 border-t border-[var(--border-rule)] pt-3 text-[13px] tabular-nums">
                <dt className="text-[var(--ink-secondary)]">Products{partial ? " (priced)" : ""}</dt><dd className="text-right font-medium text-[var(--ink-primary)]">{formatMoney(totals.subtotal)}</dd>
                <dt className="text-[var(--ink-secondary)]">Charges{partial ? " (priced)" : ""}</dt><dd className="text-right font-medium text-[var(--ink-primary)]">{formatMoney(totals.additionalCharges)}</dd>
                <dt className="text-[var(--ink-secondary)]">Discount</dt><dd className="text-right font-medium text-[var(--ink-primary)]">{formatMoney(totals.discount)}</dd>
                <dt className="text-[var(--ink-secondary)]">Tax</dt><dd className="text-right font-medium text-[var(--ink-primary)]">{formatMoney(totals.tax)}</dd>
              </dl>
              <div className="grid gap-1 border-t border-[var(--border-rule)] pt-3">
                <span className="text-[11px] text-[var(--ink-muted)]">Estimated total</span>
                <strong className="break-words text-2xl font-semibold leading-tight tracking-[-0.025em] tabular-nums text-[var(--ink-primary)]" data-testid="estimate-total">{formatMoney(totals.grandTotal)}</strong>
                {totals.grandTotal === null && <p className="text-xs text-[var(--ink-muted)]">{totals.excessiveDiscount ? "Discount exceeds the subtotal and charges." : "Total pending until all items are priced."}</p>}
              </div>
            </aside>
          </div>
        </div>
      </div>

      {/* Persistent action bar: the one place to save, always visible. */}
      <div className="shrink-0 border-t border-[var(--border-card)] bg-[var(--bg-surface)] pb-[env(safe-area-inset-bottom)]">
        <div className={cn("mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3 py-2.5", gutter)}>
          <div className="min-w-0">
            <span role="status" className={cn("block text-xs", failure ? "text-[var(--status-lost-ink)]" : "text-[var(--ink-muted)]")}>
              {saving ? "Saving…" : failure ? "Save failed" : draft ? "Unsaved changes" : "All changes saved"}
            </span>
            <span className="block truncate text-[13px] font-semibold tabular-nums text-[var(--ink-primary)]">
              <span className="font-normal text-[var(--ink-muted)]">Total </span>{formatMoney(totals.grandTotal)}
            </span>
          </div>
          <button type="button" className={btnAccent} disabled={!draft || locked || Boolean(review) || openingReview} onClick={() => void save()}>Save Estimate</button>
        </div>
      </div>
    </div>
  );
}