"use client";

/* eslint-disable @next/next/no-img-element */

import {
  CheckCircle2,
  Heart,
  Maximize2,
  MessageCircle,
  Scale,
  Send,
} from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ShareSelectionButton } from "@/components/session/share-selection-button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type {
  Category,
  CollaborativeSessionBundle,
  SharedProduct,
} from "@/lib/types";

const VISITOR_KEY = "vizora_visitor_key";
const productToggle = "gap-1 rounded-[4px] border-hairline-strong px-1 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-on-primary sm:gap-2 sm:px-2";

function getVisitorKey() {
  const existing = window.localStorage.getItem(VISITOR_KEY);
  if (existing) return existing;

  const next =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  window.localStorage.setItem(VISITOR_KEY, next);
  return next;
}

export function CollaborativeSessionView({
  bundle,
  demoPath,
  embedded = false,
  onShortlistChange,
}: {
  bundle: CollaborativeSessionBundle;
  demoPath?: string;
  embedded?: boolean;
  onShortlistChange?: (ids: string[]) => void;
}) {
  const { session, vendor, categories, products } = bundle;
  const Container = embedded ? "div" : "main";
  const SelectionTitle = embedded ? "h2" : "h1";
  const CategoryTitle = embedded ? "h3" : "h2";
  const [favoriteIds, setFavoriteIds] = useState(
    () => new Set(bundle.shortlistedProductIds),
  );
  const [discussedIds, setDiscussedIds] = useState(
    () => new Set(bundle.discussedProductIds),
  );
  const [notesByProduct, setNotesByProduct] = useState(bundle.notesByProduct);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [zoomProduct, setZoomProduct] = useState<SharedProduct | null>(null);
  const dialogTrigger = useRef<HTMLButtonElement | null>(null);
  const grouped = groupProducts(categories, products);
  const phoneDigits = vendor.phone?.replace(/\D/g, "");
  const compareProducts = compareIds
    .map((productId) => products.find((product) => product.id === productId))
    .filter((product): product is SharedProduct => Boolean(product));

  async function recordEvent(
    eventType:
      | "product_viewed"
      | "product_shortlisted"
      | "compare_opened"
      | "note_added"
      | "discussed"
      | "session_opened",
    productId?: string,
    metadata: Record<string, unknown> = {},
  ) {
    if (demoPath) return;
    await fetch(`/api/session/${session.share_token}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventType,
        productId,
        visitorKey: getVisitorKey(),
        metadata,
      }),
      keepalive: true,
    }).catch(() => undefined);
  }

  useEffect(() => {
    if (demoPath) return;
    void recordEvent("session_opened");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoPath, session.share_token]);

  useEffect(() => {
    if (demoPath) return;
    const viewed = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const productId = (entry.target as HTMLElement).dataset.productId;
          if (!productId || viewed.has(productId)) return;
          viewed.add(productId);
          void recordEvent("product_viewed", productId);
        });
      },
      { threshold: 0.55 },
    );

    document
      .querySelectorAll<HTMLElement>("[data-product-id]")
      .forEach((element) => observer.observe(element));

    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoPath, products.length]);

  function toggleFavorite(productId: string) {
    const next = new Set(favoriteIds);
    const selected = !next.delete(productId);
    if (selected) next.add(productId);
    setFavoriteIds(next);
    onShortlistChange?.([...next]);
    void recordEvent("product_shortlisted", productId, { selected });
  }

  function toggleDiscussed(productId: string) {
    const next = new Set(discussedIds);
    const selected = !next.delete(productId);
    if (selected) next.add(productId);
    setDiscussedIds(next);
    void recordEvent("discussed", productId, { selected });
  }

  function toggleCompare(productId: string) {
    const next = compareIds.includes(productId)
      ? compareIds.filter((id) => id !== productId)
      : [...compareIds, productId].slice(-3);
    setCompareIds(next);
  }

  function addNote(productId: string) {
    const note = noteDrafts[productId]?.trim();
    if (!note) return;
    setNotesByProduct((current) => ({
      ...current,
      [productId]: [...(current[productId] ?? []), note],
    }));
    setNoteDrafts((current) => ({ ...current, [productId]: "" }));
    void recordEvent("note_added", productId, { note });
  }

  function restoreDialogFocus(event: Event) {
    if (dialogTrigger.current?.isConnected) {
      event.preventDefault();
      dialogTrigger.current.focus({ preventScroll: true });
    }
  }

  return (
    <Container className={cn("bg-surface-card text-ink", !embedded && "customer-selection min-h-screen pb-24")}>
      <section className={cn("border-b border-hairline bg-surface-soft", embedded ? "px-3.5 py-3.5 sm:px-7 sm:py-4" : "px-4 py-5 sm:py-6")}>
        <div className={cn(!embedded && "mx-auto max-w-5xl")}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="uppercase-label text-body">{vendor.business_name}</p>
              <SelectionTitle className={cn("mt-1.5 leading-tight break-words", embedded ? "text-xl font-semibold tracking-tight sm:text-2xl" : "editorial-title text-2xl sm:text-4xl")}>
                {session.title}
              </SelectionTitle>
              {session.customer_name && !embedded ? (
                <p className="mt-2 text-sm text-body">{session.customer_name}</p>
              ) : null}
            </div>
            <ShareSelectionButton path={demoPath} />
          </div>

          <dl className={cn("flex flex-wrap gap-x-4 gap-y-1 text-sm", embedded ? "mt-2" : "mt-4 border-t border-hairline pt-3")}>
            <SessionStat label="Products" value={products.length} />
            <SessionStat label="Shortlist" value={favoriteIds.size} />
            {!embedded && <SessionStat label="Discussed" value={discussedIds.size} />}
          </dl>
        </div>
      </section>

      <section className={cn("grid min-w-0 gap-7", embedded ? "px-3.5 py-3.5 sm:px-7 sm:py-4" : "mx-auto max-w-5xl px-4 py-5")}>
        {grouped.map((group) => (
          <div key={group.name} className={cn("grid min-w-0", embedded ? "gap-2.5" : "gap-4")}>
            <CategoryTitle className={cn("font-semibold leading-snug", embedded ? "text-sm" : "text-lg sm:text-xl")}>{group.name}</CategoryTitle>
            <div
              className={cn(
                "grid min-w-0",
                embedded
                  ? "auto-cols-[minmax(14rem,86%)] grid-flow-col snap-x snap-mandatory gap-2.5 overflow-x-auto pb-2 @min-[33rem]:auto-cols-[44%] @min-[40rem]:auto-cols-auto @min-[40rem]:grid-flow-row @min-[40rem]:grid-cols-3 @min-[40rem]:gap-3 @min-[40rem]:overflow-visible @min-[40rem]:pb-0"
                  : "gap-4 sm:grid-cols-2 lg:grid-cols-3",
              )}
            >
              {group.products.map((product) => (
                <SessionProductCard
                  key={product.id}
                  product={product}
                  compact={embedded}
                  prioritizeImage={product.id === products[0]?.id}
                  favorite={favoriteIds.has(product.id)}
                  discussed={discussedIds.has(product.id)}
                  inCompare={compareIds.includes(product.id)}
                  notes={notesByProduct[product.id] ?? []}
                  noteDraft={noteDrafts[product.id] ?? ""}
                  onNoteDraftChange={(value) =>
                    setNoteDrafts((current) => ({ ...current, [product.id]: value }))
                  }
                  onFavorite={() => toggleFavorite(product.id)}
                  onDiscussed={() => toggleDiscussed(product.id)}
                  onCompare={() => toggleCompare(product.id)}
                  onAddNote={() => addNote(product.id)}
                  onZoom={(event) => {
                    dialogTrigger.current = event.currentTarget;
                    setZoomProduct(product);
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </section>

      <div className={cn(
        "border-t border-hairline-strong bg-surface-soft",
        embedded ? "px-3.5 py-2 sm:px-7" : "fixed inset-x-0 bottom-0 z-40 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]",
      )}>
        <div className={cn("flex items-center justify-between gap-3", !embedded && "mx-auto max-w-5xl")}>
          {phoneDigits ? (
            <Button asChild variant="outline" className="rounded-[4px] border-hairline-strong px-3">
              <a href={`https://wa.me/${phoneDigits}`}>
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Ask showroom
              </a>
            </Button>
          ) : (
            <p className="self-center text-sm text-body">{embedded ? "Pick two or three finishes to compare." : "Select two or three products to compare."}</p>
          )}
          <Button
            variant="ink"
            className="shrink-0 px-3 sm:px-4"
            disabled={compareIds.length < 2}
            aria-haspopup="dialog"
            onClick={(event) => {
              dialogTrigger.current = event.currentTarget;
              setCompareMode(true);
              void recordEvent("compare_opened", undefined, { compareIds });
            }}
          >
            <Scale className="h-4 w-4" />
            Compare {compareIds.length ? `(${compareIds.length})` : ""}
          </Button>
        </div>
      </div>

      <Dialog open={Boolean(zoomProduct)} onOpenChange={() => setZoomProduct(null)}>
        <DialogContent className="max-w-4xl p-0" aria-describedby={undefined} onCloseAutoFocus={restoreDialogFocus}>
          <DialogTitle className="sr-only">{zoomProduct?.name}</DialogTitle>
          {zoomProduct ? (
            <img
              src={getProductImage(zoomProduct)?.public_url}
              alt={getProductImage(zoomProduct)?.alt_text ?? zoomProduct.name}
              className="max-h-[86vh] w-full object-contain"
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={compareMode && compareProducts.length > 0} onOpenChange={setCompareMode}>
        <DialogContent className="max-w-5xl" onCloseAutoFocus={restoreDialogFocus}>
          <DialogHeader>
            <DialogTitle>Compare products</DialogTitle>
            <DialogDescription>
              Review the material and finish of each option side by side.
            </DialogDescription>
          </DialogHeader>
          <div
            role="region"
            aria-label="Side-by-side products"
            tabIndex={0}
            className="grid auto-cols-[minmax(8rem,1fr)] grid-flow-col gap-2 overflow-x-auto p-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink sm:gap-4 sm:p-5"
          >
            {compareProducts.map((product) => (
              <div key={product.id} className="min-w-0 border border-hairline p-2 sm:p-3">
                {getProductImage(product) ? (
                  <img
                    src={getProductImage(product)?.public_url}
                    alt={getProductImage(product)?.alt_text ?? product.name}
                    className="aspect-[4/3] w-full object-cover"
                  />
                ) : null}
                <p className="uppercase-label mt-3 text-muted">{product.sku}</p>
                <h3 className="mt-1 font-semibold">{product.name}</h3>
                <div className="mt-3 grid gap-2 text-sm text-body">
                  <ComparisonLine label="Material" value={product.material_type} />
                  <ComparisonLine label="Finish" value={product.finish_color} />
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </Container>
  );
}

function SessionProductCard({
  product,
  compact,
  prioritizeImage,
  favorite,
  discussed,
  inCompare,
  notes,
  noteDraft,
  onNoteDraftChange,
  onFavorite,
  onDiscussed,
  onCompare,
  onAddNote,
  onZoom,
}: {
  product: SharedProduct;
  compact: boolean;
  prioritizeImage: boolean;
  favorite: boolean;
  discussed: boolean;
  inCompare: boolean;
  notes: string[];
  noteDraft: string;
  onNoteDraftChange: (value: string) => void;
  onFavorite: () => void;
  onDiscussed: () => void;
  onCompare: () => void;
  onAddNote: () => void;
  onZoom: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const image = getProductImage(product);
  const ProductTitle = compact ? "h4" : "h3";

  return (
    <article
      data-product-id={product.id}
      className={cn("min-w-0 border border-hairline bg-surface-soft", compact && "@container grid snap-start grid-rows-[auto_1fr] overflow-hidden rounded-[5px]")}
    >
      <div className="relative bg-surface-card">
        {image ? (
          <img
            loading={prioritizeImage ? undefined : "lazy"}
            decoding="async"
            src={image.public_url}
            alt={image.alt_text ?? product.name}
            className="aspect-[4/3] w-full object-cover"
          />
        ) : (
          <div className="grid aspect-[4/3] place-items-center text-body">
            No image
          </div>
        )}
        {image && (
          <Button
            type="button"
            onClick={onZoom}
            variant="outline"
            size="icon"
            className="absolute right-2 top-2 bg-surface-soft"
            aria-label={`Zoom ${product.name} image`}
            aria-haspopup="dialog"
          >
            <Maximize2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>

      <div className={cn("grid gap-3", compact ? "grid-rows-[1fr_auto] p-2.5 sm:p-3" : "p-3 sm:p-4")}>
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="uppercase-label text-body">{product.sku}</p>
            {discussed && !compact ? (
              <Badge variant="accent">
                <CheckCircle2 className="mr-1 h-3 w-3" />
                Discussed
              </Badge>
            ) : null}
          </div>
          <ProductTitle className={cn("mt-1.5 font-semibold leading-snug break-words", compact ? "text-base" : "text-lg")}>
            {product.name}
          </ProductTitle>
          {product.description && !compact ? (
            <p className="mt-2 text-sm leading-6 text-body">{product.description}</p>
          ) : null}
          <div className={cn("grid grid-cols-2 gap-2", compact ? "mt-2" : "mt-3 border-t border-hairline pt-3")}>
            <ComparisonLine label="Material" value={product.material_type} />
            <ComparisonLine label="Finish" value={product.finish_color} />
          </div>
          {product.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {product.tags.map((tag) => (
                <Badge key={tag} variant="outline">{tag}</Badge>
              ))}
            </div>
          )}
        </div>

        <div className={cn("grid gap-2", compact ? "grid-cols-2" : "grid-cols-3")}>
          <Button
            variant="outline"
            aria-pressed={favorite}
            className={productToggle}
            onClick={onFavorite}
          >
            <Heart className={cn("h-4 w-4", favorite && "fill-current", compact && "hidden @min-[14rem]:block")} aria-hidden="true" />
            Save
          </Button>
          <Button
            variant="outline"
            aria-pressed={inCompare}
            className={productToggle}
            onClick={onCompare}
          >
            <Scale className={cn("h-4 w-4", compact && "hidden @min-[14rem]:block")} aria-hidden="true" />
            Compare
          </Button>
          {!compact && (
            <Button
              variant="outline"
              aria-pressed={discussed}
              className={productToggle}
              onClick={onDiscussed}
            >
              <CheckCircle2 className="h-4 w-4" />
              Discussed
            </Button>
          )}
        </div>

        {!compact && (
          <details className="border-t border-hairline">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-body hover:text-ink">
              Notes{notes.length > 0 ? ` (${notes.length})` : ""}
            </summary>
            <div className="grid gap-3 pb-1">
              {notes.slice(-2).map((note, index) => (
                <p key={`${note}-${index}`} className="text-sm leading-6 break-words text-body">{note}</p>
              ))}
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <Textarea
                  value={noteDraft}
                  onChange={(event) => onNoteDraftChange(event.target.value)}
                  aria-label={`Note for ${product.name}`}
                  placeholder="Add note"
                  className="min-h-12"
                />
                <Button size="icon" variant="outline" onClick={onAddNote} aria-label="Add note">
                  <Send className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </details>
        )}
      </div>
    </article>
  );
}

function SessionStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-row-reverse items-baseline gap-1.5">
      <dt className="text-body">{label}</dt>
      <dd className="font-semibold tabular-nums text-ink">{value}</dd>
    </div>
  );
}

function ComparisonLine({
  label,
  value,
}: {
  label: string;
  value: string | null;
}) {
  return (
    <div>
      <p className="uppercase-label text-body">{label}</p>
      <p className="mt-1 text-sm text-body-strong">{value || "On request"}</p>
    </div>
  );
}

function getProductImage(product: SharedProduct) {
  return product.images.find((image) => image.is_primary) ?? product.images[0];
}

function groupProducts(categories: Pick<Category, "id" | "name">[], products: SharedProduct[]) {
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const groups = new Map<string, { name: string; products: SharedProduct[] }>();

  for (const product of products) {
    const name =
      (product.category_id && categoryById.get(product.category_id)?.name) ||
      "Uncategorized";
    groups.set(name, {
      name,
      products: [...(groups.get(name)?.products ?? []), product],
    });
  }

  return Array.from(groups.values());
}
