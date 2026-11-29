"use client";

import Image from "next/image";
import { ArrowRight, Check, ChevronDown, Plus, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { demoSelectionPath, sampleSelection } from "@/components/marketing/sample-selection";
import { ShareSelectionButton } from "@/components/session/share-selection-button";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { SharedProduct } from "@/lib/types";

const { products, session } = sampleSelection;
const attributes = [
  { label: "Material", key: "material_type" },
  { label: "Finish", key: "finish_color" },
] as const;

export function SelectionComparisonDemo({
  shortlistedIds,
  onShortlistChange,
  onViewSales,
}: {
  shortlistedIds: string[];
  onShortlistChange: (ids: string[]) => void;
  onViewSales: () => void;
}) {
  const id = useId();
  const shortlistHeading = useRef<HTMLHeadingElement>(null);
  const [pair, setPair] = useState(() => products.slice(0, 2));
  const [showAll, setShowAll] = useState(false);
  const alternatives = products.filter((product) => !pair.some((selected) => selected.id === product.id));
  const compared = showAll ? [...pair, ...alternatives] : pair;
  const shortlist = products.filter((product) => shortlistedIds.includes(product.id));
  const sharePath = `${demoSelectionPath}?${new URLSearchParams({
    finishes: [...new Set([...compared.map((product) => product.id), ...shortlistedIds])].join(","),
    shortlist: shortlistedIds.join(","),
  })}`;

  function toggleShortlist(productId: string) {
    onShortlistChange(shortlistedIds.includes(productId)
      ? shortlistedIds.filter((id) => id !== productId)
      : [...shortlistedIds, productId]);
  }

  function replaceFinish(index: number, productId: string) {
    const replacement = alternatives.find((product) => product.id === productId);
    if (!replacement) return;
    setPair((current) => current.map((product, position) => position === index ? replacement : product));
  }

  return (
    <div className="bg-surface-card text-ink">
      <header className="px-3 pt-4 pb-4 sm:px-6 sm:pt-6">
        <h3 className="text-2xl font-semibold leading-tight tracking-tight text-ink">{session.title}</h3>
        <p className="mt-1 text-sm leading-6 text-body">If Jamie confirms the olive pantry finish, select it for the quote and check the Sales workspace. If Jamie needs more time, share the options for review.</p>
      </header>

      <div className="space-y-4 px-3 pb-5 sm:space-y-5 sm:px-6 sm:pb-6">
        <fieldset className="min-w-0 rounded-xl border border-hairline bg-surface-soft px-3 pt-1 pb-3 sm:px-4 sm:pb-4">
          <legend className="px-1.5 text-sm font-semibold text-ink">Browse finishes</legend>
          <div className="grid gap-3 @min-[35rem]:grid-cols-2 @min-[52rem]:grid-cols-[1fr_1fr_auto] @min-[52rem]:items-end">
            {pair.map((product, index) => (
              <div key={index} className="min-w-0">
                <label htmlFor={`${id}-finish-${index}`} className="mb-1 block text-sm font-medium text-body">
                  {index === 0 ? "First finish" : "Second finish"}
                </label>
                <div className="relative">
                  <Select
                    id={`${id}-finish-${index}`}
                    value={product.id}
                    onChange={(event) => replaceFinish(index, event.target.value)}
                    className="h-11 appearance-none rounded-lg border-body bg-surface-soft px-3 pr-9 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-[var(--accent-hover)] sm:text-sm"
                  >
                    <option value={product.id}>{product.name}</option>
                    {alternatives.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </Select>
                  <ChevronDown size={16} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-body" aria-hidden="true" />
                </div>
              </div>
            ))}
            {alternatives.length > 0 && (
              <Button
                type="button"
                variant="outline"
                aria-pressed={showAll}
                onClick={() => setShowAll((current) => !current)}
                className="w-full rounded-lg border-body px-3 hover:border-[var(--accent-hover)] hover:bg-[var(--accent-soft)] focus-visible:ring-[var(--accent-hover)] focus-visible:ring-offset-2 aria-pressed:border-[var(--accent-hover)] aria-pressed:bg-[var(--accent-soft)] aria-pressed:text-[var(--accent-hover)] @min-[35rem]:col-span-2 @min-[52rem]:col-span-1"
              >
                {showAll ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                Compare all {products.length} finishes
              </Button>
            )}
          </div>
        </fieldset>

        <h4 id={`${id}-compare-title`} className="text-base font-semibold text-ink">Compare finishes</h4>
        <ul
          aria-labelledby={`${id}-compare-title`}
          role="list"
          className={cn(
            "grid gap-3 sm:gap-4",
            showAll ? "@min-[48rem]:grid-cols-3" : "@min-[35rem]:grid-cols-2",
          )}
        >
          {compared.map((product) => (
            <li key={product.id} className="min-w-0">
              <ComparisonCard
                product={product}
                saved={shortlistedIds.includes(product.id)}
                onToggleShortlist={() => toggleShortlist(product.id)}
              />
            </li>
          ))}
        </ul>

        <section
          aria-labelledby={`${id}-shortlist-title`}
          className="grid gap-4 rounded-xl border border-hairline bg-surface-soft p-3 sm:p-4 @min-[40rem]:grid-cols-[minmax(0,1fr)_auto] @min-[40rem]:items-center"
        >
          <div className="min-w-0">
            <h4
              id={`${id}-shortlist-title`}
              ref={shortlistHeading}
              tabIndex={-1}
              className="w-fit rounded-sm text-base font-semibold focus:outline-2 focus:outline-offset-2 focus:outline-[var(--accent-hover)]"
            >
              Selected for quote <span className="font-medium tabular-nums text-body">({shortlist.length})</span>
            </h4>
            <p role="status" className={shortlist.length > 0 ? "sr-only" : "mt-1 text-sm leading-5 text-body"}>
              {shortlist.length > 0
                ? `${shortlist.length} ${shortlist.length === 1 ? "finish" : "finishes"} shortlisted. ${shortlist.map((product) => product.name).join(", ")}.`
                : "Select a finish to see it in the Sales workspace."}
            </p>
            {shortlist.length > 0 && (
              <ul role="list" className="mt-2 flex flex-wrap gap-2">
                {shortlist.map((product) => (
                  <li key={product.id} className="flex max-w-full items-center gap-1 rounded-lg bg-surface-card pl-3 text-sm font-medium text-ink">
                    <span className="min-w-0">{product.name}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${product.name} from quote list`}
                      onClick={() => {
                        shortlistHeading.current?.focus();
                        toggleShortlist(product.id);
                      }}
                      className="grid size-11 shrink-0 place-items-center rounded-lg text-body transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-hover)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-hover)]"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ShareSelectionButton path={sharePath} preview />
            <Button
              type="button"
              variant="outline"
              onClick={onViewSales}
              className="rounded-lg border-[var(--accent)] bg-[var(--accent)] px-3 text-on-primary hover:border-[var(--accent-hover)] hover:bg-[var(--accent-hover)] focus-visible:ring-[var(--accent-hover)] focus-visible:ring-offset-2"
            >
              View Sales workspace
              <ArrowRight size={16} aria-hidden="true" />
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}

function ComparisonCard({
  product,
  saved,
  onToggleShortlist,
}: {
  product: SharedProduct;
  saved: boolean;
  onToggleShortlist: () => void;
}) {
  const titleId = useId();
  const image = product.images.find((item) => item.is_primary) ?? product.images[0];
  const shortlistAction = saved ? "Remove from quote list" : "Select for quote";

  return (
    <article
      aria-labelledby={titleId}
      className={cn(
        "group flex h-full min-w-0 flex-col overflow-hidden rounded-xl border bg-surface-soft shadow-sm transition-[transform,border-color,box-shadow] duration-200 hover:shadow-md focus-within:border-[var(--accent-hover)] motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none",
        saved ? "border-[var(--accent-hover)]" : "border-hairline-strong hover:border-[var(--accent)]",
      )}
    >
      <div className="relative aspect-[16/9] max-h-36 overflow-hidden border-b border-hairline bg-surface-elevated">
        {image ? (
          <Image
            src={image.public_url}
            alt={image.alt_text ?? ""}
            fill
            unoptimized
            className="object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.025]"
          />
        ) : (
          <div className="grid size-full place-items-center text-sm text-body">No image available</div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <div className="flex min-h-5 flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <p className="text-xs font-medium text-body">{product.sku}</p>
          {saved && (
            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--accent-hover)]">
              <Check size={13} aria-hidden="true" />
              Selected for quote
            </span>
          )}
        </div>
        <h5 id={titleId} className="mt-1 text-lg font-semibold leading-snug tracking-tight text-ink sm:text-xl">{product.name}</h5>

        <div className="mt-auto pt-3">
          <dl className="grid grid-cols-2 gap-3 rounded-lg bg-surface-card p-2.5">
            {attributes.map(({ label, key }) => (
              <div key={key} className="min-w-0">
                <dt className="text-xs text-body">{label}</dt>
                <dd className="mt-0.5 text-sm font-medium wrap-break-word text-ink">{product[key] ?? "On request"}</dd>
              </div>
            ))}
          </dl>
          <Button
            type="button"
            variant="outline"
            onClick={onToggleShortlist}
            aria-label={`${shortlistAction}: ${product.name}`}
            className={cn(
              "mt-3 w-full justify-between rounded-lg px-3 focus-visible:ring-[var(--accent-hover)] focus-visible:ring-offset-2",
              saved
                ? "border-[var(--accent-hover)] bg-[var(--accent-soft)] text-[var(--accent-hover)] hover:border-[var(--accent-hover)] hover:bg-surface-elevated"
                : "border-[var(--accent)] bg-[var(--accent)] text-on-primary hover:border-[var(--accent-hover)] hover:bg-[var(--accent-hover)]",
            )}
          >
            {shortlistAction}
            {saved ? <X size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
          </Button>
        </div>
      </div>
    </article>
  );
}
