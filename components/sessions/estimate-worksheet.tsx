"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronDown, Ellipsis, Plus, Trash2 } from "lucide-react";
import { Fragment, useRef, useState, useSyncExternalStore } from "react";
import { EstimateDocuments } from "./estimate-documents";
import type { EstimateDocumentEntry } from "@/lib/estimates/document-service";
import { EstimateReconciliation } from "./estimate-reconciliation";
import type { EstimateReview } from "@/lib/estimates/selection";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OptionSelect } from "@/components/ui/option-select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, workspaceFetch } from "@/lib/client-api";
import {
  calculateEstimate, currencies, needsProductDetails, newEstimateLine, saveSchema, selectedSku, units,
  type Estimate, type EstimateLine, type Pricing, type ProductSnapshot, type Worksheet,
} from "@/lib/estimates/calculation";

type Props = {
  estimate: Estimate;
  vendorId: string;
  session: { title: string; customerName: string | null; status: "active" | "archived" };
  library: ProductSnapshot[];
  documents: EstimateDocumentEntry[];
  notes: { id: string; text: string; product?: string }[];
};

type LocalDraft = Worksheet & { version: number; saveId: string };
const subscribe = () => () => {};
const selectClass = "min-h-9 px-2";
const unitOptions = units.map((unit) => ({ value: unit, label: unit }));
const currencyOptions = currencies.map((currency) => ({ value: currency, label: currency }));
const discountOptions = [{ value: "percent", label: "Percentage" }, { value: "fixed", label: "Fixed amount" }];
const numericInput = "h-9 min-h-9 px-2 text-right tabular-nums";
const cell = "min-w-0 p-0 sm:p-2";
const mobileLabel = "block text-xs text-muted sm:hidden";
const fieldClass = "grid min-w-0 gap-1 text-sm font-medium";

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

export function EstimateWorksheet(props: Props) {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return hydrated ? <WorksheetEditor {...props} /> : <p className="p-6" role="status">Loading estimate…</p>;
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
    <div className="mx-auto grid w-full max-w-[1440px] gap-5 p-4 sm:p-6">
      <header className="grid gap-3 border-b border-hairline pb-4">
        <Link href={`/sessions?session=${estimate.session_id}${session.status === "archived" ? "&status=all" : ""}`}
          className="w-fit text-sm text-accent underline">Back to customer session</Link>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-ink">Estimate EST-{estimate.estimate_number}</h2>
            <p className="text-sm text-body">{session.customerName ?? "Customer name unavailable"} · {session.title}</p>
            <p className="mt-1 text-sm text-muted">
              Revision {estimate.revision} · Created <time dateTime={estimate.created_at}>{new Date(estimate.created_at).toLocaleDateString()}</time>
              {" "}<Badge variant="outline" className="capitalize">{estimate.status}</Badge>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span role="status" className="basis-full text-sm text-muted sm:basis-auto">
              {saving ? "Saving…" : failure ? "Save failed" : draft ? "Unsaved changes" : "Saved"}
            </span>
            <Button variant="outline" className="px-3 sm:px-5" aria-label="Review estimate changes" loading={openingReview} disabled={Boolean(draft || review || saving)} title={draft ? "Save worksheet edits before reviewing changes" : undefined}
              onClick={() => void openReview()}><span className="sm:hidden">Review changes</span><span className="hidden sm:inline">Review estimate changes</span></Button>
            <Button className="px-3 sm:px-5" disabled={!draft || locked || Boolean(review) || openingReview} onClick={() => void save()}>Save Estimate</Button>
          </div>
        </div>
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
        {reviewFailure && <p role="alert" className="text-sm text-destructive">{reviewFailure}</p>}
        {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
        {storageFailed && <p role="alert" className="text-sm text-destructive">Browser recovery storage is unavailable. Save before leaving this page.</p>}
        {signInRequired && (
          <Link className="w-fit text-sm underline" href={`/login?next=${encodeURIComponent(path)}`}>
            Sign in to resume this estimate
          </Link>
        )}
        {conflict && <Button variant="outline" className="w-fit" onClick={() => window.location.reload()}>Reload saved estimate</Button>}
        {stale && draft && (
          <div className="grid gap-2 rounded-control border border-hairline p-3 text-sm">
            <p>A newer version was saved. The worksheet shows that version. A browser draft is also available.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={confirmed.status !== "draft"} onClick={() => edit(draft)}>Restore browser draft</Button>
              <Button variant="outline" onClick={() => { store(null, draft.saveId); setDraft(null); }}>Keep saved version</Button>
            </div>
          </div>
        )}
      </header>

      {review && <EstimateReconciliation api={reviewApi} vendorId={vendorId} review={review}
        onReview={updateReview} onSaved={setConfirmed} onClose={() => setReview(null)} />}

      <fieldset disabled={readOnly || Boolean(review)}
        className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid min-w-0 gap-4">
          <section aria-labelledby="estimate-lines" className="min-w-0 rounded-panel border border-hairline bg-surface-card">
            <div className="grid gap-3 border-b border-hairline p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id="estimate-lines" className="font-semibold text-ink">Line items <span className="ml-1 text-sm font-normal tabular-nums text-muted">{lines.length}</span></h3>
                {gaps > 0 && <span className="text-xs text-muted">{gaps} {gaps === 1 ? "item needs" : "items need"} details or pricing</span>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-44 flex-1">
                  <Input aria-label="Find a product in your library" type="search" value={search}
                    onChange={(event) => setSearch(event.target.value)} placeholder="Add product by name or SKU" />
                  {search.trim() && (
                    <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-auto rounded-control border border-hairline bg-surface-card p-1 shadow-lg">
                      {!matches.length && <li className="p-2 text-sm text-muted">No matching products.</li>}
                      {matches.map((product) => (
                        <li key={product.id}>
                          <button type="button" className="w-full rounded-control px-3 py-2 text-left text-sm hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-focus-ring"
                            onClick={() => { append(product); setSearch(""); }}>
                            <span className="sr-only">Add </span>{product.name}{product.sku && <span className="ml-2 text-xs text-muted">{product.sku}</span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" disabled={readOnly || Boolean(review)}><Plus className="size-4" /> Add charge <ChevronDown className="size-4" /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => append(null, "Installation")}>Add Installation</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => append(null, "Delivery")}>Add Delivery</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => append(null)}>Add Manual Charge</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            <Table className="block sm:table sm:table-fixed">
              <TableHeader className="hidden sm:table-header-group">
                <TableRow className="bg-surface-soft text-xs">
                  <TableHead>Item</TableHead>
                  <TableHead className="w-16 text-right">Qty</TableHead>
                  <TableHead className="w-[140px]">Unit</TableHead>
                  <TableHead className="w-[116px] text-right">Price · {pricing.currency}</TableHead>
                  <TableHead className="w-24 text-right">Amount</TableHead>
                  <TableHead className="w-12"><span className="sr-only">Line details</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="block sm:table-row-group">
                {!lines.length && <TableRow className="block sm:table-row"><TableCell colSpan={6} className="block p-6 text-center text-sm text-muted sm:table-cell">Add a product or charge to start this estimate.</TableCell></TableRow>}
                {lines.map((line, index) => {
                  const number = index + 1;
                  const sku = selectedSku(line);
                  const needsDetails = needsProductDetails(line);
                  const open = expandedLine === line.id;
                  return (
                    <Fragment key={line.id}>
                      <TableRow className="grid grid-cols-[minmax(0,.65fr)_minmax(0,1.45fr)_minmax(0,1fr)] items-center gap-3 p-3 sm:table-row sm:p-0">
                        <TableCell className={`${cell} col-span-3 whitespace-normal sm:pl-4`}>
                          {line.snapshot ? (
                            <div className="grid gap-1">
                              <p className="break-words font-medium text-ink">{line.snapshot.name}</p>
                              {sku && <p className="break-all text-xs text-muted">{sku}</p>}
                              {line.snapshot.variants.length > 0 && (
                                <OptionSelect label={`Finish for line ${number}`} className={`${selectClass} max-w-64`} value={line.variantId ?? ""}
                                  placeholder="Choose finish" disabled={readOnly || Boolean(review)} options={[
                                    { value: "base", label: line.snapshot.finish || "Base product" },
                                    ...line.snapshot.variants.map(({ id, label, sku }) => ({ value: id, label: sku ? `${label} · ${sku}` : label })),
                                  ]} onValueChange={(variantId) => changeLine(line.id, { variantId, enteredSku: "", unitPrice: "" })} />
                              )}
                              {line.variantId && !selectedSku({ ...line, enteredSku: "" }) && (
                                <Input aria-label={`SKU for line ${number}`} placeholder="Enter SKU" value={line.enteredSku} maxLength={120}
                                  onChange={(event) => changeLine(line.id, { enteredSku: event.target.value, unitPrice: "" })} />
                              )}
                            </div>
                          ) : <Input aria-label={`Charge name for line ${number}`} placeholder="Charge name" value={line.name} maxLength={300}
                            onChange={(event) => changeLine(line.id, { name: event.target.value })} />}
                        </TableCell>
                        <TableCell className={cell}>
                          <span className={mobileLabel}>Qty</span>
                          <Input className={numericInput} aria-label={`Quantity for line ${number}`} inputMode="decimal" value={line.quantity}
                            onChange={(event) => changeLine(line.id, { quantity: event.target.value })} />
                        </TableCell>
                        <TableCell className={cell}>
                          <span className={mobileLabel}>Unit</span>
                          <OptionSelect label={`Unit for line ${number}`} className={selectClass} value={line.unit} options={unitOptions}
                            disabled={readOnly || Boolean(review)} onValueChange={(unit) => changeLine(line.id, { unit: unit as EstimateLine["unit"] })} />
                          {line.unit === "Custom" && <Input className="mt-1" aria-label={`Custom unit for line ${number}`}
                            value={line.customUnit} maxLength={80} onChange={(event) => changeLine(line.id, { customUnit: event.target.value })} />}
                        </TableCell>
                        <TableCell className={cell}>
                          <span className={mobileLabel}>Price · {pricing.currency}</span>
                          <Input className={numericInput} aria-label={`Unit price for line ${number}`} inputMode="decimal" value={line.unitPrice}
                            disabled={needsDetails} placeholder={needsDetails ? "—" : "0.00"}
                            onChange={(event) => changeLine(line.id, { unitPrice: event.target.value })} />
                        </TableCell>
                        <TableCell className={`${cell} col-span-2 font-medium tabular-nums sm:text-right`}>
                          <span className={mobileLabel}>Amount</span>
                          {totals.lineTotals[index] ?? "—"}
                        </TableCell>
                        <TableCell className={`${cell} justify-self-end sm:pr-3`}>
                          <Button type="button" variant="ghost" size="icon" className="size-8"
                            aria-expanded={open} aria-label={`Details for line ${number}`}
                            onClick={() => setExpandedLine(open ? null : line.id)}><Ellipsis aria-hidden="true" /></Button>
                        </TableCell>
                      </TableRow>
                      {open && (
                        <TableRow className="block bg-surface-soft sm:table-row">
                          <TableCell colSpan={6} className="block whitespace-normal p-3 sm:table-cell sm:px-4">
                            {line.snapshot?.description && <p className="mb-2 text-xs text-muted">{line.snapshot.description}</p>}
                            <div className="flex flex-wrap items-center gap-2">
                              <Input className="min-w-40 flex-1" aria-label={`Notes for line ${number}`} placeholder="Line notes" value={line.notes} maxLength={4000}
                                onChange={(event) => changeLine(line.id, { notes: event.target.value })} />
                              <Button type="button" variant="ghost" size="icon" aria-label={`Move line ${number} up`} disabled={!index}
                                onClick={() => move(index, -1)}><ArrowUp aria-hidden="true" /></Button>
                              <Button type="button" variant="ghost" size="icon" aria-label={`Move line ${number} down`} disabled={number === lines.length}
                                onClick={() => move(index, 1)}><ArrowDown aria-hidden="true" /></Button>
                              <Button type="button" variant="ghost" size="icon" aria-label={`Remove line ${number}`}
                                onClick={() => edit({ pricing, lines: lines.filter(({ id }) => id !== line.id) })}><Trash2 aria-hidden="true" /></Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </section>
        </div>
        <aside aria-labelledby="estimate-summary" className="grid min-w-0 gap-4 rounded-panel border border-hairline bg-surface-card p-4 xl:row-span-2">
          <div className="flex items-center justify-between gap-3">
            <h3 id="estimate-summary" className="font-semibold text-ink">Summary</h3>
            <OptionSelect label="Currency" className="min-h-8 w-20 px-2" value={pricing.currency} options={currencyOptions}
              disabled={readOnly || Boolean(review)} onValueChange={(currency) => changePricing({ currency: currency as Pricing["currency"] })} />
          </div>
          <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 text-sm tabular-nums">
            <dt>Products{partial ? " (priced)" : ""}</dt><dd className="text-right">{formatMoney(totals.subtotal)}</dd>
            <dt>Charges{partial ? " (priced)" : ""}</dt><dd className="text-right">{formatMoney(totals.additionalCharges)}</dd>
            <dt>Discount</dt><dd className="text-right">{formatMoney(totals.discount)}</dd>
            <dt>Tax</dt><dd className="text-right">{formatMoney(totals.tax)}</dd>
          </dl>
          <div className="grid gap-1 border-t border-hairline pt-3">
            <span className="text-sm text-body">Estimated total</span>
            <strong className="break-words text-2xl font-semibold tabular-nums text-ink" data-testid="estimate-total">{formatMoney(totals.grandTotal)}</strong>
            {totals.grandTotal === null && <p className="text-xs text-muted">{totals.excessiveDiscount ? "Discount exceeds the subtotal and charges." : "Total pending until all items are priced."}</p>}
          </div>
          <details className="border-t border-hairline pt-3">
            <summary className="cursor-pointer text-sm font-medium text-ink">Discount and tax</summary>
            <div className="mt-3 grid gap-3">
              <div className="grid grid-cols-2 gap-2">
                <div className={fieldClass}>Discount type
                  <OptionSelect label="Discount type" className={selectClass} value={pricing.discountType} options={discountOptions}
                    disabled={readOnly || Boolean(review)} onValueChange={(discountType) => changePricing({ discountType: discountType as Pricing["discountType"] })} />
                </div>
                <label className={fieldClass}>Discount ({pricing.discountType === "percent" ? "%" : pricing.currency})
                  <Input className={numericInput} inputMode="decimal" value={pricing.discountValue} onChange={(event) => changePricing({ discountValue: event.target.value })} />
                </label>
              </div>
              <label className={fieldClass}>Tax rate (%)
                <Input className={numericInput} inputMode="decimal" value={pricing.taxRate} onChange={(event) => changePricing({ taxRate: event.target.value })} />
              </label>
            </div>
          </details>
        </aside>
        <details className="rounded-panel border border-hairline bg-surface-card p-4 xl:col-start-1">
          <summary className="cursor-pointer text-sm font-medium text-ink">Notes and assumptions{notes.length ? ` · ${notes.length} customer ${notes.length === 1 ? "note" : "notes"}` : ""}</summary>
          <div className="mt-4 grid gap-3">
            {!!notes.length && <ul className="grid gap-2 text-sm text-body">{notes.map(({ id, text, product }) => (
              <li key={id} className="whitespace-pre-wrap break-words">{product && <strong>{product} · </strong>}{text}</li>
            ))}</ul>}
            <label className={fieldClass}>Estimate notes (internal)
              <Textarea value={pricing.notes} maxLength={4000} onChange={(event) => changePricing({ notes: event.target.value })} />
            </label>
            <label className={fieldClass}>Assumptions (internal)
              <Textarea value={pricing.assumptions} maxLength={4000} onChange={(event) => changePricing({ assumptions: event.target.value })} />
            </label>
            {([
              ["customerNotes", "Customer-facing notes"],
              ["customerAssumptions", "Customer-facing pricing assumptions"],
              ["customerExclusions", "Customer-facing exclusions"],
              ["customerDecisions", "Customer-facing unresolved decisions"],
            ] as const).map(([field, label]) => (
              <label key={field} className={fieldClass}>{label}
                <Textarea value={pricing[field] ?? ""} maxLength={4000}
                  onChange={(event) => changePricing({ [field]: event.target.value })} />
              </label>
            ))}
          </div>
        </details>
      </fieldset>
    </div>
  );
}
