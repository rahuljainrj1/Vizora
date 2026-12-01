"use client";

import { useId, useRef, useState } from "react";
import Image from "next/image";
import { Check, Copy, RotateCcw } from "lucide-react";
import { sampleSelection } from "@/components/marketing/sample-selection";
import { Button } from "@/components/ui/button";
import type { SharedProduct } from "@/lib/types";

const { products, session, vendor, notesByProduct } = sampleSelection;
const initialIds = sampleSelection.shortlistedProductIds;
const pendingReviewId = "olive";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-hover)]";

function primaryImage(product: SharedProduct) {
  return product.images.find((item) => item.is_primary) ?? product.images[0];
}

function buildQuoteSummary(list: SharedProduct[]) {
  const header = `${session.title} - ${session.customer_name}`;
  const lines = list.map((product) => {
    const noteLines = (notesByProduct[product.id] ?? []).map((note) => `  Note: ${note}`);
    return [`${product.sku} | ${product.name} | ${product.finish_color}`, ...noteLines].join("\n");
  });
  return [header, "", ...lines].join("\n");
}

export function ProductShowcase() {
  const id = useId();
  const [shortlistedIds, setShortlistedIds] = useState<string[]>(() => [...initialIds]);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const readyToPrice = products.filter((product) => shortlistedIds.includes(product.id));
  const awaitingReview = products.find(
    (product) => product.id === pendingReviewId && !shortlistedIds.includes(product.id),
  );

  function toggle(productId: string) {
    setCopied(false);
    setShortlistedIds((current) =>
      current.includes(productId) ? current.filter((item) => item !== productId) : [...current, productId],
    );
    setFlashId(productId);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashId(null), 1200);
  }

  function reset() {
    setCopied(false);
    setFlashId(null);
    setShortlistedIds([...initialIds]);
  }

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(buildQuoteSummary(readyToPrice));
      setCopied(true);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="@container min-w-0 overflow-hidden rounded-panel border border-hairline-strong bg-surface-soft text-ink shadow-panel">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pt-4 sm:px-6 sm:pt-5">
        <p className="text-sm font-semibold text-ink">{vendor.business_name}</p>
        <p className="text-xs font-medium text-body">Sample appointment</p>
      </div>
      <p className="px-4 pb-4 pt-1 text-sm text-body sm:px-6">
        Choose a finish on the tablet. The quote list fills in as you go.
      </p>

      <div className="grid gap-5 bg-surface-card p-4 sm:gap-6 sm:p-6 @min-[46rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] @min-[46rem]:items-start">
        {/* Customer tablet */}
        <section aria-labelledby={`${id}-customer`} className="min-w-0">
          <h3 id={`${id}-customer`} className="mb-2 text-sm font-semibold text-ink">
            {session.customer_name} on the tablet
          </h3>
          <div className="rounded-[1.75rem] border-[6px] border-[color-mix(in_srgb,var(--ink)_88%,transparent)] bg-surface-soft p-3 shadow-sm sm:p-4">
            <p className="mb-3 text-base font-semibold leading-tight text-ink">{session.title}</p>
            <ul className="grid grid-cols-2 gap-2.5" role="list">
              {products.map((product) => (
                <li key={product.id} className="min-w-0">
                  <Swatch
                    product={product}
                    chosen={shortlistedIds.includes(product.id)}
                    onToggle={() => toggle(product.id)}
                  />
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Salesperson quote list */}
        <section
          aria-labelledby={`${id}-quote`}
          aria-live="polite"
          className="min-w-0 overflow-hidden rounded-panel border border-hairline-strong bg-surface-soft shadow-panel"
        >
          <div className="vizora-stripe h-1" aria-hidden="true" />
          <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4">
            <div className="min-w-0">
              <h3 id={`${id}-quote`} className="editorial-title text-xl leading-tight text-ink">
                Ready to price
              </h3>
              <p className="mt-0.5 text-xs text-body">Your view, updated live</p>
            </div>
            <span className="shrink-0 rounded-badge bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-semibold tabular-nums text-[var(--accent-hover)]">
              {readyToPrice.length}
              <span className="sr-only"> finishes ready to price</span>
            </span>
          </div>

          {readyToPrice.length > 0 ? (
            <ul className="divide-y divide-hairline border-y border-hairline" role="list">
              {readyToPrice.map((product) => (
                <SheetRow key={product.id} product={product} highlight={flashId === product.id} />
              ))}
            </ul>
          ) : (
            <p className="border-y border-hairline px-4 py-6 text-sm text-body">
              Nothing chosen yet. Tap a finish on the tablet to add it here.
            </p>
          )}

          <div className="m-4 overflow-hidden rounded-control border border-dashed border-hairline-strong">
            <h4 className="bg-surface-elevated px-3 py-2 text-sm font-semibold text-ink">Still needs an answer</h4>
            {awaitingReview ? (
              <ul role="list">
                <SheetRow product={awaitingReview} highlight={flashId === awaitingReview.id} />
              </ul>
            ) : (
              <p className="px-3 py-3 text-sm text-body">Every finish you discussed has an answer.</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-hairline bg-surface-card px-4 py-3">
            <Button
              type="button"
              variant="outline"
              disabled={readyToPrice.length === 0}
              onClick={copySummary}
              className={`min-h-11 w-full justify-center gap-2 rounded-control border-[var(--accent)] bg-[var(--accent)] px-4 text-on-primary hover:border-[var(--accent-hover)] hover:bg-[var(--accent-hover)] disabled:opacity-50 sm:w-auto ${focusRing}`}
            >
              <Copy size={16} aria-hidden="true" />
              {copied ? "Quote summary copied" : "Copy quote summary"}
            </Button>
            <button
              type="button"
              onClick={reset}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-sm font-medium text-body hover:text-ink ${focusRing}`}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Reset demo
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

function Swatch({
  product,
  chosen,
  onToggle,
}: {
  product: SharedProduct;
  chosen: boolean;
  onToggle: () => void;
}) {
  const image = primaryImage(product);
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onToggle}
      className={`flex w-full flex-col overflow-hidden rounded-panel border bg-surface-soft text-left transition-[border-color,box-shadow] motion-reduce:transition-none ${focusRing} ${
        chosen ? "border-[var(--accent)] shadow-sm" : "border-hairline-strong hover:border-[var(--accent)]"
      }`}
    >
      <span className="photo-ratio placeholder-fill relative block w-full">
        {image && (
          <Image
            src={image.public_url}
            alt=""
            fill
            unoptimized
            sizes="(min-width: 640px) 200px, 45vw"
            className="object-cover"
          />
        )}
        {chosen && (
          <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-[var(--accent)] text-on-primary shadow">
            <Check size={16} aria-hidden="true" />
          </span>
        )}
      </span>
      <span className="grid gap-0.5 p-2.5">
        <span className="text-sm font-semibold leading-tight text-ink">{product.name}</span>
        <span className="text-xs text-body">{product.finish_color}</span>
        <span className={`mt-1 text-xs font-semibold ${chosen ? "text-[var(--accent-hover)]" : "text-body"}`}>
          {chosen ? "Chosen" : "Tap to choose"}
        </span>
      </span>
    </button>
  );
}

function SheetRow({ product, highlight }: { product: SharedProduct; highlight: boolean }) {
  const image = primaryImage(product);
  const notes = notesByProduct[product.id];
  return (
    <li
      className={`px-4 py-3 transition-colors duration-700 motion-reduce:transition-none ${
        highlight ? "bg-[var(--accent-soft)]" : "bg-transparent"
      }`}
    >
      <div className="flex items-center gap-3">
        {image && (
          <Image
            src={image.public_url}
            alt=""
            width={40}
            height={40}
            unoptimized
            className="size-10 shrink-0 rounded-badge border border-hairline object-cover"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink">{product.name}</p>
          <p className="text-xs text-body">{product.finish_color}</p>
        </div>
        <code className="shrink-0 rounded-badge bg-surface-elevated px-1.5 py-0.5 font-mono text-xs font-semibold text-ink">
          {product.sku}
        </code>
      </div>
      {notes?.length ? (
        <div className="ml-[3.25rem] mt-2 border-l-2 border-[var(--accent)] pl-3 text-sm leading-5 text-body">
          <span className="sr-only">Appointment note: </span>
          {notes.map((note, index) => (
            <p key={index}>&ldquo;{note}&rdquo;</p>
          ))}
        </div>
      ) : null}
    </li>
  );
}