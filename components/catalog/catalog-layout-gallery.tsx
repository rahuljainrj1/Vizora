"use client";

import {
  Check,
  Columns2,
  Film,
  LayoutGrid,
  ListChecks,
  PanelsTopLeft,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { WorkspaceSplitView } from "@/components/app/workspace-split-view";
import { Badge } from "@/components/ui/badge";
import {
  CinematicShowcase,
  CollaborativeDecisionLayout,
  EditorialFullBleed,
  MaterialFocusSplit,
  sampleDisplayProducts,
  VisualGridCards,
} from "@/components/catalog/product-display-layouts";
import { cn } from "@/lib/utils";

type LayoutId = "editorial" | "material" | "grid" | "cinematic" | "decision";

const LAYOUT_OPTIONS: {
  id: LayoutId;
  title: string;
  description: string;
  bestFor: string;
  icon: LucideIcon;
}[] = [
  {
    id: "editorial",
    title: "Editorial Full Bleed",
    description: "High-emotion hero presentation for flagship products and catalog covers.",
    bestFor: "Flagship products and covers",
    icon: PanelsTopLeft,
  },
  {
    id: "material",
    title: "Material Focus Split",
    description: "Detailed evaluation with product information and material emphasis.",
    bestFor: "Material and finish evaluation",
    icon: Columns2,
  },
  {
    id: "grid",
    title: "Visual Grid Card",
    description: "Fast image-first browsing for categories and shortlist building.",
    bestFor: "Collections and browsing",
    icon: LayoutGrid,
  },
  {
    id: "cinematic",
    title: "Cinematic Showcase",
    description: "Dark, immersive product storytelling for premium showroom presentation.",
    bestFor: "Premium product stories",
    icon: Film,
  },
  {
    id: "decision",
    title: "Collaborative Decision",
    description: "A calm comparison view for customer review, notes, and finalization.",
    bestFor: "Comparisons and decisions",
    icon: ListChecks,
  },
];

export function CatalogLayoutGallery() {
  const [selectedId, setSelectedId] = useState<LayoutId>(LAYOUT_OPTIONS[0].id);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const selected =
    LAYOUT_OPTIONS.find((layout) => layout.id === selectedId) ?? LAYOUT_OPTIONS[0];
  const SelectedIcon = selected.icon;

  function selectLayout(id: LayoutId) {
    setSelectedId(id);
    setMobileDetailOpen(true);
  }

  return (
    <WorkspaceSplitView
      listLabel="Catalog layout patterns"
      detailLabel={selected.title}
      mobileDetailOpen={mobileDetailOpen}
      onBack={() => setMobileDetailOpen(false)}
      list={
        <div className="p-3 sm:p-4">
          <div className="flex items-center justify-between gap-3 px-1 pb-3">
            <p className="text-sm font-semibold text-ink">Layout patterns</p>
            <Badge variant="outline">{LAYOUT_OPTIONS.length} layouts</Badge>
          </div>
          <ol className="grid gap-2">
            {LAYOUT_OPTIONS.map((layout, index) => {
              const active = layout.id === selected.id;
              const Icon = layout.icon;
              return (
                <li key={layout.id}>
                  <button
                    type="button"
                    onClick={() => selectLayout(layout.id)}
                    aria-current={active ? "true" : undefined}
                    className={cn(
                      "grid min-h-[88px] w-full grid-cols-[40px_1fr_auto] items-center gap-3 rounded-control border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                      active
                        ? "border-accent bg-surface-card shadow-xs"
                        : "border-hairline bg-canvas hover:border-hairline-strong hover:bg-surface-soft",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-10 place-items-center rounded-control border",
                        active
                          ? "border-accent/20 bg-accent-soft text-accent"
                          : "border-hairline bg-surface-soft text-muted",
                      )}
                      aria-hidden="true"
                    >
                      <Icon className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="uppercase-label block text-muted">
                        Layout {index + 1}
                      </span>
                      <span className="mt-1 block text-sm font-semibold text-ink">
                        {layout.title}
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-body">
                        {layout.bestFor}
                      </span>
                    </span>
                    {active ? (
                      <Check className="size-4 text-accent" aria-hidden="true" />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      }
      detail={
        <div className="grid min-w-0 gap-5">
          <div className="flex items-start gap-3">
            <span
              className="grid size-11 shrink-0 place-items-center rounded-control border border-accent/20 bg-accent-soft text-accent"
              aria-hidden="true"
            >
              <SelectedIcon className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="uppercase-label text-muted">
                Layout {LAYOUT_OPTIONS.findIndex((layout) => layout.id === selected.id) + 1}
              </p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
                {selected.title}
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-body">
                {selected.description}
              </p>
            </div>
          </div>

          <div className="min-w-0">{renderLayoutPreview(selected.id)}</div>

          <div className="flex flex-wrap items-center gap-2 rounded-control border border-hairline bg-surface-soft px-4 py-3">
            <span className="text-xs font-semibold text-body-strong">Best for</span>
            <Badge variant="outline">{selected.bestFor}</Badge>
          </div>
        </div>
      }
    />
  );
}

function renderLayoutPreview(layout: LayoutId) {
  const [featured, windowProduct, laminateProduct] = sampleDisplayProducts;

  if (layout === "material") {
    return <MaterialFocusSplit product={windowProduct} />;
  }

  if (layout === "grid") {
    return <VisualGridCards products={sampleDisplayProducts} />;
  }

  if (layout === "cinematic") {
    return <CinematicShowcase product={laminateProduct} />;
  }

  if (layout === "decision") {
    return <CollaborativeDecisionLayout products={sampleDisplayProducts} />;
  }

  return <EditorialFullBleed product={featured} />;
}
