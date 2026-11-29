"use client";

import { useId, useRef, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import Image from "next/image";
import { ArrowRight, Check, Clock3, MessageSquare } from "lucide-react";
import { sampleSelection } from "@/components/marketing/sample-selection";
import { SelectionComparisonDemo } from "@/components/marketing/selection-comparison-demo";
import { Button } from "@/components/ui/button";
import type { SharedProduct } from "@/lib/types";

const tabClass = "inline-flex min-h-11 items-center justify-center rounded-md px-2 text-[13px]! font-semibold! whitespace-nowrap text-body transition-colors hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-hover)] data-[state=active]:bg-surface-soft data-[state=active]:text-[var(--accent-hover)] data-[state=active]:shadow-sm sm:px-4 sm:text-sm!";
const panelClass = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-hover)] data-[state=inactive]:hidden";
const { products, session, vendor, notesByProduct } = sampleSelection;
const pendingReviewId = "olive";

export function ProductShowcase() {
  const id = useId();
  const [shortlistedIds, setShortlistedIds] = useState(() => sampleSelection.shortlistedProductIds);
  const [view, setView] = useState("sales");
  const customerTab = useRef<HTMLButtonElement>(null);
  const salesTab = useRef<HTMLButtonElement>(null);
  const readyToPrice = products.filter((product) => shortlistedIds.includes(product.id));
  const awaitingReview = products.find((product) => product.id === pendingReviewId && !shortlistedIds.includes(product.id));

  function viewSales() {
    setView("sales");
    salesTab.current?.focus();
  }

  function viewCustomer() {
    setView("customer");
    customerTab.current?.focus();
  }

  return (
    <Tabs.Root
      value={view}
      onValueChange={setView}
      className="@container min-w-0 overflow-hidden rounded-xl border border-hairline-strong bg-surface-soft text-ink shadow-lg shadow-[color-mix(in_srgb,var(--ink)_16%,transparent)]"
    >
      <div className="grid min-w-0 items-center gap-2 border-b border-hairline px-3 py-3 sm:gap-3 sm:px-6 @min-[38rem]:grid-cols-[1fr_auto]">
        <p className="text-sm font-semibold text-ink">{vendor.business_name}</p>
        <Tabs.List
          aria-label="Product demo views"
          className="grid min-w-0 grid-cols-2 gap-1 rounded-lg bg-surface-elevated p-1"
        >
          <Tabs.Trigger value="sales" ref={salesTab} className={tabClass}>
            Sales workspace
          </Tabs.Trigger>
          <Tabs.Trigger value="customer" ref={customerTab} className={tabClass}>
            Customer view
          </Tabs.Trigger>
        </Tabs.List>
      </div>

      <Tabs.Content value="customer" forceMount className={panelClass}>
        <SelectionComparisonDemo
          shortlistedIds={shortlistedIds}
          onShortlistChange={setShortlistedIds}
          onViewSales={viewSales}
        />
      </Tabs.Content>

      <Tabs.Content value="sales" className={panelClass}>
        <div className="grid gap-4 bg-surface-card p-3 pt-4 sm:gap-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div>
              <h3 className="text-2xl font-semibold leading-tight tracking-tight text-ink sm:text-3xl">{session.title}</h3>
              <p className="mt-1 text-sm text-body">{session.customer_name}</p>
            </div>
            <p className="text-xs font-medium text-body">Sample appointment</p>
          </div>

          <div className="grid gap-3 @min-[42rem]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] sm:gap-4">
            <section aria-labelledby={`${id}-quote`} className="min-w-0 overflow-hidden rounded-xl border border-[color-mix(in_srgb,var(--accent)_45%,var(--hairline))] bg-surface-soft shadow-sm">
              <div className="flex items-center gap-2.5 border-b border-hairline bg-[var(--accent-soft)] px-3 py-2.5 sm:px-4">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--accent)] text-on-primary">
                  <Check size={18} aria-hidden="true" />
                </span>
                <h4 id={`${id}-quote`} className="text-base font-semibold text-ink">Ready to price</h4>
                <span className="ml-auto rounded-md bg-surface-soft px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--accent-hover)]">{readyToPrice.length}<span className="sr-only"> selected</span></span>
              </div>
              {readyToPrice.length > 0 ? (
                <ul className="divide-y divide-hairline px-3 sm:px-4" role="list">
                  {readyToPrice.map((product) => (
                    <li key={product.id} className="py-3.5">
                      <FinishDetail product={product} />
                      <AppointmentNote productId={product.id} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-4 text-sm text-body">Select a finish in Customer view to add it to the quote list.</p>
              )}
            </section>

            <section aria-labelledby={`${id}-review`} className="min-w-0 overflow-hidden rounded-xl border border-hairline-strong bg-surface-soft">
              <div className="flex items-center gap-2.5 border-b border-hairline bg-surface-elevated px-3 py-2.5 sm:px-4">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-hairline-strong bg-surface-soft text-body">
                  <Clock3 size={17} aria-hidden="true" />
                </span>
                <h4 id={`${id}-review`} className="text-base font-semibold text-ink">Awaiting customer input</h4>
              </div>
              {awaitingReview ? (
                <div className="px-3 py-3.5 sm:px-4">
                  <FinishDetail product={awaitingReview} />
                  <AppointmentNote productId={awaitingReview.id} />
                </div>
              ) : (
                <p className="p-4 text-sm text-body">The pantry finish is now on the quote list.</p>
              )}
            </section>
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              className="w-full justify-between rounded-lg border-[var(--accent)] bg-[var(--accent)] px-3 text-on-primary hover:border-[var(--accent-hover)] hover:bg-[var(--accent-hover)] focus-visible:ring-[var(--accent-hover)] focus-visible:ring-offset-2 sm:w-auto"
              onClick={viewCustomer}
            >
              Update customer choices
              <ArrowRight size={16} aria-hidden="true" />
            </Button>
          </div>
        </div>
      </Tabs.Content>
    </Tabs.Root>
  );
}

function FinishDetail({ product }: { product: SharedProduct }) {
  const image = product.images.find((item) => item.is_primary) ?? product.images[0];
  return (
    <div className="flex items-center gap-3">
      {image && (
        <Image
          src={image.public_url}
          alt=""
          width={64}
          height={64}
          unoptimized
          className="size-12 shrink-0 rounded-lg border border-hairline object-cover sm:size-16"
        />
      )}
      <div className="min-w-0">
        <h5 className="text-base font-semibold leading-tight text-ink sm:text-lg">{product.name}</h5>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-body">
          <code className="rounded-md bg-surface-elevated px-1.5 py-0.5 font-mono font-semibold text-ink">{product.sku}</code>
          <span>{product.finish_color}</span>
        </div>
      </div>
    </div>
  );
}

function AppointmentNote({ productId }: { productId: string }) {
  const notes = notesByProduct[productId];
  if (!notes?.length) return null;

  return (
    <blockquote className="mt-3 flex items-start gap-2 rounded-lg bg-surface-card px-3 py-2.5 text-sm leading-5 text-body">
      <MessageSquare size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        {notes.map((note, index) => <p key={index}>“{note}”</p>)}
      </div>
    </blockquote>
  );
}
