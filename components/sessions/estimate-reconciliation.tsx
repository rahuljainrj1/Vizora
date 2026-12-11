"use client";

import { useRef, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OptionSelect } from "@/components/ui/option-select";
import { Input } from "@/components/ui/input";
import { ApiError, workspaceFetch } from "@/lib/client-api";
import type { Estimate } from "@/lib/estimates/calculation";
import { statusLabels, type EstimateReview, type ReviewItem } from "@/lib/estimates/selection";

type Change =
  | { type: "keep" | "remove"; productId: string; lineId: string }
  | { type: "exclude"; productId: string }
  | { type: "add" | "replace"; productId: string; lineId?: string; variantId: string; unitPrice: string; enteredSku: string };



export function EstimateReconciliation({ api, vendorId, review, onReview, onSaved, onClose }: {
  api: string;
  vendorId: string;
  review: EstimateReview;
  onReview: (value: EstimateReview) => void;
  onSaved: (value: Estimate) => void;
  onClose: () => void;
}) {
  const [staged, setStaged] = useState<{ action: Change; label: string }[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [message, setMessage] = useState("");
  const [outdated, setOutdated] = useState(false);
  const requestId = useRef<string | null>(null);
  const submitting = useRef(false);
  const itemsWithDifferences = review.items.filter((item) => item.differences.length);
  const replacements = review.items.flatMap((item) => item.lines.filter((line) => line.stale || item.status === "alternative"));
  const queuedLines = new Set(staged.flatMap(({ action }) => {
    if (action.type === "exclude") {
      return review.items.find(({ productId }) => productId === action.productId)?.lines.map(({ id }) => id) ?? [];
    }
    return "lineId" in action && action.lineId ? [action.lineId] : [];
  }));
  const queuedProducts = new Set(staged.flatMap(({ action }) =>
    action.type === "add" || action.type === "replace" || action.type === "exclude" ? [action.productId] : []));

  function stage(action: Change, label: string) {
    requestId.current = null;
    setStaged((current) => [...current, { action, label }]);
    setEditing(null);
    setFailure("");
    setMessage("");
  }

  async function refresh() {
    const latest = await workspaceFetch<EstimateReview>(vendorId, api);
    onReview(latest);
    setStaged([]);
    setEditing(null);
    setOutdated(false);
    requestId.current = null;
  }

  async function reload() {
    setBusy(true);
    setFailure("");
    try {
      await refresh();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not reload changes.");
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    if (!staged.length || submitting.current || outdated) return;
    submitting.current = true;
    requestId.current ??= crypto.randomUUID();
    setBusy(true);
    setFailure("");
    try {
      const saved = await workspaceFetch<Estimate>(vendorId, api, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: requestId.current, version: review.estimate.version, selectionVersion: review.selectionVersion,
          actions: staged.map(({ action }) => action),
        }),
      });
      onSaved(saved);
      setMessage("Estimate changes applied.");
      setStaged([]);
      setEditing(null);
      setOutdated(true);
      requestId.current = null;
      await refresh();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) setOutdated(true);
      setFailure(error instanceof Error ? error.message : "Could not apply estimate changes.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <section aria-label="Review estimate changes" className="grid gap-4 rounded-panel border border-hairline bg-surface-soft p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-h4 font-semibold text-ink">Review estimate changes</h3>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void reload()}>Reload review</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={onClose}>Close review</Button>
        </div>
      </div>
      {failure && <p role="alert" className="text-detail text-destructive">{failure}</p>}
      {message && <p role="status" className="text-detail text-ink">{message}</p>}
      {outdated && <p className="text-detail text-muted">Reload the review before applying more changes.</p>}
      {!review.editable && <p className="text-detail text-muted">This estimate is read-only.</p>}
      {!itemsWithDifferences.length && <p className="text-detail text-muted">No selection differences to review.</p>}
      <fieldset disabled={busy || outdated || !review.editable} className="grid min-w-0 gap-3">
        {itemsWithDifferences.map((item) => (
          <article key={item.productId} aria-label={item.name} className="grid gap-2 rounded-control border border-hairline bg-surface-card p-3">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-semibold">{item.name}</h4>
              {item.category && <span className="text-caption text-muted">{item.category}</span>}
              <Badge variant={item.status === "confirmed" && !item.question ? "accent" : "outline"}>{statusLabels[item.status]}</Badge>
              {item.reviewed && <Badge variant="outline">{item.excludedFromEstimate ? "Excluded from this estimate" : "Reviewed"}</Badge>}
            </div>
            <ul className="flex flex-wrap gap-2 text-detail text-body">
              {item.differences.map((difference) => <li key={difference} className="rounded-control bg-surface-soft px-2 py-1">{difference}</li>)}
            </ul>
            {item.question && <p className="whitespace-pre-wrap break-words text-detail"><strong>Unresolved question</strong> · {item.question}</p>}
            {item.lines.map((line) => (
              <div key={line.id} className="flex flex-wrap items-center gap-2 text-detail">
                <span>{line.name}{line.sku && ` · ${line.sku}`}</span>
                {line.reviewed && <Badge variant="outline">Kept in estimate</Badge>}
                {line.stale && <Button size="sm" variant="outline" disabled={queuedLines.has(line.id)}
                  onClick={() => stage({ type: "remove", productId: item.productId, lineId: line.id }, `Remove ${line.name}`)}>
                  Remove stale item
                </Button>}
                {!line.reviewed && <Button size="sm" variant="outline" disabled={queuedLines.has(line.id)}
                  onClick={() => stage({ type: "keep", productId: item.productId, lineId: line.id }, `Keep ${line.name}`)}>
                  Keep in estimate
                </Button>}
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              {item.canAdd && editing !== item.productId && (
                <Button size="sm" variant="outline" disabled={queuedProducts.has(item.productId)}
                  onClick={() => setEditing(item.productId)}>Add or replace</Button>
              )}
              {item.canExclude && <Button size="sm" variant="outline"
                disabled={queuedProducts.has(item.productId) || item.lines.some(({ id }) => queuedLines.has(id))}
                onClick={() => stage({ type: "exclude", productId: item.productId }, `Exclude ${item.name} from this estimate`)}>
                {item.lines.length ? "Remove and exclude from this estimate" : "Exclude from this estimate"}
              </Button>}
            </div>
            {editing === item.productId && item.product && (
              <PriceForm item={item} product={item.product} replacements={item.status === "confirmed"
                ? replacements.filter(({ id }) => !queuedLines.has(id)) : []} onCancel={() => setEditing(null)}
                onStage={stage} disabled={busy || outdated || !review.editable} />
            )}
          </article>
        ))}
        {!!staged.length && (
          <div className="grid gap-2">
            <h4 className="font-semibold">Changes to apply</h4>
            <ul className="grid gap-1">
              {staged.map(({ label }, index) => (
                <li key={index} className="flex flex-wrap items-center gap-2 text-detail">
                  {label}
                  <Button variant="ghost" size="sm" aria-label={`Undo ${label}`} onClick={() => {
                    requestId.current = null;
                    setStaged((current) => current.filter((_, at) => at !== index));
                  }}>Undo</Button>
                </li>
              ))}
            </ul>
            <Button className="w-fit" loading={busy} onClick={() => void apply()}>Apply estimate changes</Button>
          </div>
        )}
      </fieldset>
      {!!review.history.length && (
        <details className="text-detail">
          <summary className="cursor-pointer font-medium">Reconciliation history</summary>
          <ul className="mt-2 grid gap-2">
            {review.history.map((entry) => (
              <li key={entry.request_id}>
                <time dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString()}</time>
                <span> · {entry.actions.join(", ")}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function PriceForm({ item, product, replacements, onStage, onCancel, disabled }: {
  item: ReviewItem;
  product: NonNullable<ReviewItem["product"]>;
  replacements: ReviewItem["lines"];
  onStage: (action: Change, label: string) => void;
  onCancel: () => void;
  disabled: boolean;
}) {
  const [lineId, setLineId] = useState("");
  const [variantId, setVariantId] = useState(product.variants.length ? "" : "base");
  const [enteredSku, setEnteredSku] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const sku = variantId === "base" ? product.sku : product.variants.find(({ id }) => id === variantId)?.sku;
  const replaced = replacements.find(({ id }) => id === lineId);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!variantId || !unitPrice || !(sku || enteredSku.trim())) return;
    onStage({ type: replaced ? "replace" : "add", productId: item.productId, lineId: replaced?.id, variantId,
      enteredSku: sku ? "" : enteredSku.trim(), unitPrice },
    replaced ? `Replace ${replaced.name} with ${item.name}` : `Add ${item.name}`);
  }

  return (
    <form onSubmit={submit} className="grid gap-2 border-t border-hairline pt-3 sm:grid-cols-2">
      {!!replacements.length && (
        <div className="grid gap-1 text-detail">Replace estimate item
          <OptionSelect label="Replace estimate item" disabled={disabled} value={lineId || "add"} onValueChange={setLineId}
            options={[{ value: "add", label: "Add as a new line" }, ...replacements.map((line) => ({
              value: line.id, label: line.sku ? `${line.name} · ${line.sku}` : line.name,
            }))]} />
        </div>
      )}
      <div className="grid gap-1 text-detail">Finish
        <OptionSelect label="Finish" placeholder="Choose a finish" disabled={disabled} value={variantId}
          onValueChange={(value) => { setVariantId(value); setEnteredSku(""); setUnitPrice(""); }}
          options={[
            { value: "base", label: product.sku ? `Base product · ${product.sku}` : "Base product" },
            ...product.variants.map(({ id, label, sku }) => ({ value: id, label: sku ? `${label} · ${sku}` : label })),
          ]} />
      </div>
      {variantId && !sku && <label className="grid gap-1 text-label">SKU
        <Input required maxLength={120} value={enteredSku} onChange={(event) => setEnteredSku(event.target.value)} />
      </label>}
      <label className="grid gap-1 text-label">Unit price
        <Input required inputMode="decimal" pattern="[0-9]{1,8}(\.[0-9]{1,4})?" value={unitPrice}
          onChange={(event) => setUnitPrice(event.target.value)} />
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <Button size="sm" type="submit" disabled={!variantId || !(sku || enteredSku.trim())}>{replaced ? "Stage replacement" : "Stage addition"}</Button>
        <Button size="sm" type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
