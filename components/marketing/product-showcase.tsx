"use client";

import { useRef, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { demoSelectionPath, sampleOverview } from "@/components/marketing/sample-selection";
import { SelectionComparisonDemo } from "@/components/marketing/selection-comparison-demo";
import { SessionOverview } from "@/components/sessions/session-overview";
import { Button } from "@/components/ui/button";

const tabClass = "min-h-11 whitespace-nowrap border-b-2 border-transparent px-2.5 text-xs font-medium text-body hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-hover)] data-[state=active]:border-[var(--accent)] data-[state=active]:bg-[var(--accent-soft)] data-[state=active]:text-[var(--accent-hover)] sm:px-4 sm:text-sm";
const panelClass = "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink data-[state=inactive]:hidden";

export function ProductShowcase({ standalone = false }: { standalone?: boolean }) {
  const [shortlistedIds, setShortlistedIds] = useState<string[]>([]);
  const [view, setView] = useState("customer");
  const salesTab = useRef<HTMLButtonElement>(null);

  function viewSales() {
    setView("sales");
    salesTab.current?.focus();
  }

  return (
    <Tabs.Root value={view} onValueChange={setView} className="@container min-w-0 overflow-hidden rounded-xl border border-hairline-strong bg-surface-soft">
      <div className="flex items-center justify-between gap-1 border-b border-hairline bg-surface-soft px-1.5 sm:gap-4 sm:px-4">
        <Tabs.List aria-label="Product demo views" className="flex min-w-0">
          <Tabs.Trigger value="customer" className={tabClass} aria-label="Customer link">
            Customer<span className="hidden sm:inline"> link</span>
          </Tabs.Trigger>
          <Tabs.Trigger value="sales" ref={salesTab} className={tabClass} aria-label="Sales workspace">
            Sales<span className="hidden sm:inline"> workspace</span>
          </Tabs.Trigger>
        </Tabs.List>
        <Link href={standalone ? `${demoSelectionPath}?view=full` : demoSelectionPath} className="inline-flex min-h-11 shrink-0 items-center gap-1 px-1.5 text-xs font-medium text-[var(--accent-hover)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-hover)] sm:px-2 sm:text-sm">
          <span className="sm:hidden">{standalone ? "Full selection" : "Full demo"}</span>
          <span className="hidden sm:inline">{standalone ? "Open full selection" : "Open full demo"}</span>
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
      <Tabs.Content value="customer" forceMount className={panelClass}>
        <SelectionComparisonDemo shortlistedIds={shortlistedIds} onShortlistChange={setShortlistedIds} onViewSales={viewSales} />
      </Tabs.Content>
      <Tabs.Content value="sales" className={panelClass}>
        <div className="grid bg-surface-card @min-[44rem]:grid-cols-[minmax(10rem,0.34fr)_1fr]">
          <div className="border-b border-hairline bg-surface-soft px-4 py-5 @min-[44rem]:border-r @min-[44rem]:border-b-0 @min-[44rem]:px-5">
            <p className="text-sm text-body">Oak &amp; Stone Showroom</p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight">Customer sessions</h2>
            <p className="mt-2 max-w-[30ch] text-sm leading-6 text-body">Use the customer’s saved finishes as the starting point for a quote.</p>
          </div>
          <div className="min-w-0 p-4 sm:p-6 @min-[44rem]:p-5">
            <SessionOverview session={{ ...sampleOverview, shortlisted_product_ids: shortlistedIds }} heading="h3" />
            <Button type="button" variant="outline" className="mt-4 rounded-md border-hairline-strong bg-surface-soft px-4" onClick={() => setView("customer")}>
              Back to comparison
            </Button>
          </div>
        </div>
      </Tabs.Content>
    </Tabs.Root>
  );
}
