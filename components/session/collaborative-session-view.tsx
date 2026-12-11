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
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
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
import { SessionActivityDisclosure } from "@/components/session/activity-disclosure";
import { Textarea } from "@/components/ui/textarea";
import { customerDecisions, statusLabels, type CustomerDecision } from "@/lib/estimates/selection";
import { ApiError, apiFetch, isTransientError } from "@/lib/client-api";
import { publicSelectionSchema, sessionEventReceiptSchema, type SessionEventInput } from "@/lib/schemas/session";
import UnavailableSession from "@/app/session/[id]/not-found";
import { cn } from "@/lib/utils";
import type {
  Category,
  CollaborativeSessionBundle,
  SharedProduct,
} from "@/lib/types";

const MAX_COMPARE_PRODUCTS = 3;
const VISITOR_KEY = "vizora_visitor_key";
const productToggle = "gap-1 rounded-[4px] border-hairline-strong px-1 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-on-primary sm:gap-2 sm:px-2";

function getVisitorKey() {
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const next = crypto.randomUUID();
    window.localStorage.setItem(VISITOR_KEY, next);
    return next;
  } catch {
    return undefined;
  }
}

type PendingAction = {
  input: SessionEventInput;
  onConfirmed: () => void;
};


export function CollaborativeSessionView({
  bundle,
  demoPath,
  embedded = false,
  setupDemo = false,
  onShortlistChange,
}: {
  bundle: CollaborativeSessionBundle;
  demoPath?: string;
  embedded?: boolean;
  setupDemo?: boolean;
  onShortlistChange?: (ids: string[]) => void;
}) {
  const { session, vendor, categories, products } = bundle;
  const Container = embedded ? "div" : "main";
  const SelectionTitle = embedded ? "h2" : "h1";
  const CategoryTitle = embedded ? "h3" : "h2";
  const [favoriteIds, setFavoriteIds] = useState(
    () => new Set(bundle.shortlistedProductIds),
  );
  const favoriteIdsRef = useRef(favoriteIds);
  const [discussedIds, setDiscussedIds] = useState(
    () => new Set(bundle.discussedProductIds),
  );
  const [decisions, setDecisions] = useState(bundle.decisionsByProduct ?? {});
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [eventError, setEventError] = useState<Record<string, string>>({});
  const writing = useRef(false);
  const version = useRef(bundle.selectionVersion);
  const sessionOpenId = useRef<string>(null);
  const queued = useRef<Record<string, PendingAction>>({});
  const [queuedIds, setQueuedIds] = useState<string[]>([]);
  const [offline, setOffline] = useState(false);
  const [checking, setChecking] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");
  const endpoint = `/api/session/${session.share_token}/events`;
  const [notesByProduct, setNotesByProduct] = useState(bundle.notesByProduct);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [shortlistOnly, setShortlistOnly] = useState(false);
  const [openCompareIds, setOpenCompareIds] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [zoomProduct, setZoomProduct] = useState<SharedProduct | null>(null);
  const productList = useRef<HTMLElement>(null);
  const viewedProducts = useRef(new Set<string>());
  const dialogTrigger = useRef<HTMLButtonElement | null>(null);
  const shortlistedProducts = products.filter((product) => favoriteIds.has(product.id));
  const sampleSharePath = setupDemo && demoPath
    ? `${demoPath.split("?")[0]}?${new URLSearchParams({
      finishes: products.map(product => product.id).join(","),
      shortlist: shortlistedProducts.map(product => product.id).join(","),
    })}`
    : demoPath;
  const visibleProducts = shortlistOnly ? shortlistedProducts : products;
  const canCompareShortlist = shortlistedProducts.length >= 2 && shortlistedProducts.length <= MAX_COMPARE_PRODUCTS;
  const grouped = groupProducts(categories, visibleProducts);
  const compareFull = compareIds.length >= MAX_COMPARE_PRODUCTS;
  const compareHint = compareFull
    ? "Compare is full. Deselect an option to add another."
    : compareIds.length === 1
      ? "Select one more product to compare."
      : compareIds.length === 2
        ? "Ready to compare. You can add one more."
        : "Select 2–3 products to compare.";
  const phoneDigits = vendor.phone?.replace(/\D/g, "");
  const compareProducts = openCompareIds
    .map((productId) => products.find((product) => product.id === productId))
    .filter((product): product is SharedProduct => Boolean(product));

  const refreshSelection = useCallback(async () => {
    if (demoPath) return true;
    setChecking(true);
    try {
      const payload = await apiFetch<unknown>(endpoint, {
        cache: "no-store", signal: AbortSignal.timeout(12_000),
      });
      const state = publicSelectionSchema.parse(payload);
      if (state.selectionVersion >= version.current) {
        version.current = state.selectionVersion;
        const favorites = new Set(state.shortlistedProductIds);
        favoriteIdsRef.current = favorites;
        setFavoriteIds(favorites);
        setDiscussedIds(new Set(state.discussedProductIds));
        setDecisions(state.decisionsByProduct);
        setNotesByProduct(state.notesByProduct);
      }
      setNeedsRefresh(false);
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) setUnavailable(true);
      else setNeedsRefresh(true);
      return false;
    } finally {
      setChecking(false);
    }
  }, [demoPath, endpoint]);

  useEffect(() => {
    if (demoPath) return;
    function connect() {
      setOffline(false);
      if (!writing.current) void refreshSelection();
    }
    function disconnect() {
      setOffline(true);
    }
    if (!navigator.onLine) disconnect();
    window.addEventListener("online", connect);
    window.addEventListener("offline", disconnect);
    window.addEventListener("focus", connectIfOnline);
    function connectIfOnline() {
      if (navigator.onLine) connect();
    }
    return () => {
      window.removeEventListener("online", connect);
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("focus", connectIfOnline);
    };
  }, [demoPath, refreshSelection]);

  async function sendEvent(input: SessionEventInput) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw new ApiError("Could not save this change.", response.status);
    const parsed = sessionEventReceiptSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success || parsed.data.data.requestId !== input.requestId) {
      throw new ApiError("The save could not be confirmed.", 503);
    }
  }

  function recordEvent(
    eventType: "product_viewed" | "compare_opened" | "session_opened",
    productId?: string,
    metadata: Record<string, unknown> = {},
    requestId = crypto.randomUUID(),
  ) {
    if (demoPath || !navigator.onLine) return;
    void sendEvent({ requestId, eventType, productId, metadata, visitorKey: getVisitorKey() }).catch((error) => {
      if (error instanceof ApiError && error.status === 404) setUnavailable(true);
    });
  }

  useEffect(() => {
    if (demoPath) return;
    sessionOpenId.current ??= crypto.randomUUID();
    recordEvent("session_opened", undefined, {}, sessionOpenId.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoPath, session.share_token]);

  useEffect(() => {
    if (demoPath) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const productId = (entry.target as HTMLElement).dataset.productId;
          if (!productId || viewedProducts.current.has(productId)) return;
          viewedProducts.current.add(productId);
          void recordEvent("product_viewed", productId);
        });
      },
      { threshold: 0.55 },
    );

    productList.current
      ?.querySelectorAll<HTMLElement>("[data-product-id]")
      .forEach((element) => observer.observe(element));

    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoPath, products.length, shortlistOnly]);

  async function submitAction(productId: string, action: PendingAction) {
    if (writing.current) return;
    if (!navigator.onLine) {
      queued.current[productId] = action;
      setQueuedIds(Object.keys(queued.current));
      setEventError((current) => ({ ...current, [productId]: "Offline. This change is waiting to be sent." }));
      return;
    }
    writing.current = true;
    setPending({ [productId]: true });
    setSaveStatus("Saving…");
    setEventError((current) => ({ ...current, [productId]: "" }));
    try {
      if (!demoPath) await sendEvent(action.input);
      delete queued.current[productId];
      action.onConfirmed();
      setSaveStatus("Saved");
      if (!demoPath) await refreshSelection();
    } catch (error) {
      setSaveStatus("");
      if (error instanceof ApiError && error.status === 404) {
        setUnavailable(true);
      } else if (error instanceof ApiError && error.status === 409) {
        delete queued.current[productId];
        setEventError((current) => ({ ...current, [productId]: "Selections changed. Review the latest choices before trying again." }));
        await refreshSelection();
      } else if (isTransientError(error) || (error instanceof DOMException && error.name === "TimeoutError")) {
        queued.current[productId] = action;
        setEventError((current) => ({ ...current, [productId]: "Save could not be confirmed. Retry this change." }));
      } else {
        delete queued.current[productId];
        setEventError((current) => ({ ...current, [productId]: "Couldn’t save this change. Check the input and try again." }));
        if (error instanceof ApiError && error.status === 422) await refreshSelection();
      }
    } finally {
      setQueuedIds(Object.keys(queued.current));
      writing.current = false;
      setPending({});
    }
  }

  function saveSelection(
    productId: string,
    eventType: "product_shortlisted" | "product_decision" | "discussed" | "note_added",
    metadata: Record<string, unknown>,
    applyDemo: () => void,
    afterSave?: () => void,
  ) {
    if (queued.current[productId] || needsRefresh || checking) return;
    void submitAction(productId, {
      input: {
        requestId: crypto.randomUUID(), eventType, productId, metadata, visitorKey: getVisitorKey(),
        expectedVersion: eventType === "note_added" ? undefined : version.current,
      },
      onConfirmed: () => {
        if (demoPath) applyDemo();
        afterSave?.();
      },
    });
  }

  function toggleFavorite(productId: string) {
    const selected = !favoriteIds.has(productId);
    void saveSelection(productId, "product_shortlisted", { selected }, () => {
      const next = new Set(favoriteIdsRef.current);
      if (selected) next.add(productId);
      else next.delete(productId);
      favoriteIdsRef.current = next;
      setFavoriteIds(next);
      if (!selected) setDecisions((current) => ({ ...current, [productId]: "selected" }));
      onShortlistChange?.([...next]);
    });
  }

  function changeDecision(productId: string, decision: CustomerDecision) {
    void saveSelection(productId, "product_decision", { decision }, () => {
      setDecisions((current) => ({ ...current, [productId]: decision }));
    });
  }

  function toggleDiscussed(productId: string) {
    const selected = !discussedIds.has(productId);
    void saveSelection(productId, "discussed", { selected }, () => {
      setDiscussedIds((current) => {
        const next = new Set(current);
        if (selected) next.add(productId);
        else next.delete(productId);
        return next;
      });
    });
  }

  function toggleCompare(productId: string) {
    const next = compareIds.includes(productId)
      ? compareIds.filter((id) => id !== productId)
      : compareFull ? compareIds : [...compareIds, productId];
    setCompareIds(next);
  }

  function addNote(productId: string) {
    const note = noteDrafts[productId]?.trim();
    if (!note) return;
    void saveSelection(productId, "note_added", { note }, () => {
      setNotesByProduct((current) => ({ ...current, [productId]: [...(current[productId] ?? []), note] }));
    }, () => {
      setNoteDrafts((current) => current[productId]?.trim() === note ? { ...current, [productId]: "" } : current);
    });
  }

  function openComparison(event: MouseEvent<HTMLButtonElement>, ids: string[]) {
    dialogTrigger.current = event.currentTarget;
    setOpenCompareIds(ids);
    void recordEvent("compare_opened", undefined, { compareIds: ids });
  }

  function restoreDialogFocus(event: Event) {
    if (dialogTrigger.current?.isConnected) {
      event.preventDefault();
      dialogTrigger.current.focus({ preventScroll: true });
    }
  }

  if (unavailable) return <UnavailableSession />;

  return (
    <Container className={cn("bg-surface-card text-ink", !embedded && "customer-selection min-h-screen pb-40 sm:pb-28")}>
      <section className={cn("border-b border-hairline bg-surface-soft", embedded ? "px-3.5 py-3.5 sm:px-7 sm:py-4" : "px-4 py-5 sm:py-6")}>
        <div className={cn(!embedded && "mx-auto max-w-5xl")}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="uppercase-label text-body">{vendor.business_name}</p>
              <SelectionTitle className={cn("mt-1.5 min-w-0 [overflow-wrap:anywhere]", embedded ? "text-h3 font-semibold tracking-tight" : "editorial-title text-h1")}>
                {session.title}
              </SelectionTitle>
              {session.customer_name && !embedded ? (
                <p className="mt-2 text-detail text-body">{session.customer_name}</p>
              ) : null}
            </div>
            <ShareSelectionButton path={sampleSharePath} preview={setupDemo} />
          </div>

          {!demoPath && (
            <div className="mt-2 text-detail text-body">
              <p role="status">{offline ? "Offline. Changes are not saved." : checking ? "Checking latest selections…" : saveStatus}</p>
              {needsRefresh && <Button variant="outline" disabled={offline || checking} onClick={() => void refreshSelection()}>Refresh selections</Button>}
            </div>
          )}
          {embedded && (
            <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-detail">
              <SessionStat label="Products" value={products.length} />
              <SessionStat label="Shortlist" value={favoriteIds.size} />
            </dl>
          )}
        </div>
      </section>

      {!demoPath && !embedded && <SessionActivityDisclosure showroom={vendor.business_name} />}

      <section ref={productList} className={cn("grid min-w-0 gap-7", embedded ? "px-3.5 py-3.5 sm:px-7 sm:py-4" : "mx-auto max-w-5xl px-4 py-5")}>
        {!embedded && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-4">
            <div role="group" aria-label="Filter products" className="flex flex-wrap gap-2">
              <Button variant={shortlistOnly ? "outline" : "ink"} aria-pressed={!shortlistOnly} onClick={() => setShortlistOnly(false)}>
                All products ({products.length})
              </Button>
              <Button variant="outline" aria-pressed={shortlistOnly} className="aria-pressed:border-accent aria-pressed:bg-accent-soft" onClick={() => setShortlistOnly(true)}>
                <Heart className="size-4" aria-hidden="true" />
                Shortlist ({shortlistedProducts.length})
              </Button>
            </div>
            {shortlistOnly && canCompareShortlist && (
              <Button
                aria-haspopup="dialog"
                onClick={(event) => openComparison(event, shortlistedProducts.map((product) => product.id))}
              >
                <Scale className="size-4" aria-hidden="true" />
                Compare shortlist
              </Button>
            )}
          </div>
        )}
        {grouped.length === 0 && (
          <div className="rounded-panel border border-hairline bg-surface-soft px-5 py-8 text-center">
            <p className="font-semibold">{shortlistOnly ? "Your shortlist is empty" : "No products in this selection"}</p>
            {shortlistOnly && (
              <>
                <p className="mt-2 text-detail text-body">Save products to review them together here.</p>
                <Button variant="outline" className="mt-4" onClick={() => setShortlistOnly(false)}>Browse products</Button>
              </>
            )}
          </div>
        )}
        {grouped.map((group) => (
          <div key={group.name} className={cn("grid min-w-0", embedded ? "gap-2.5" : "gap-4")}>
            <CategoryTitle className={cn("font-semibold", embedded ? "text-h4" : "text-h3")}>{group.name}</CategoryTitle>
            <div
              className={cn(
                "grid min-w-0",
                embedded
                  ? "auto-cols-[minmax(14rem,86%)] grid-flow-col snap-x snap-mandatory gap-2.5 overflow-x-auto pb-2 @min-[33rem]:auto-cols-[44%] @min-[40rem]:auto-cols-auto @min-[40rem]:grid-flow-row @min-[40rem]:grid-cols-3 @min-[40rem]:gap-3 @min-[40rem]:overflow-visible @min-[40rem]:pb-0"
                  : "vizora-product-grid",
              )}
            >
              {group.products.map((product) => (
                <SessionProductCard
                  key={product.id}
                  product={product}
                  compact={embedded}
                  prioritizeImage={product.id === products[0]?.id}
                  favorite={favoriteIds.has(product.id)}
                  decision={decisions[product.id] ?? "selected"}
                  pending={Boolean(Object.keys(pending).length || checking || needsRefresh || queuedIds.includes(product.id))}
                  eventError={eventError[product.id] ?? ""}
                  onRetry={queuedIds.includes(product.id) ? () => {
                    const action = queued.current[product.id];
                    if (action) void submitAction(product.id, action);
                  } : undefined}
                  retryDisabled={offline || checking || needsRefresh || Boolean(Object.keys(pending).length)}
                  onDecision={(decision) => changeDecision(product.id, decision)}
                  discussed={discussedIds.has(product.id)}
                  inCompare={compareIds.includes(product.id)}
                  compareFull={compareFull}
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
        embedded ? "px-3.5 py-2 sm:px-7" : "vizora-action-bar fixed inset-x-0",
      )}>
        <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-2", !embedded && "mx-auto max-w-5xl")}>
          <p role="status" className="basis-full text-reading text-body sm:basis-auto sm:flex-1">{compareHint}</p>
          {phoneDigits && (
            <Button asChild variant="outline" className="rounded-[4px] border-hairline-strong px-3">
              <a href={`https://wa.me/${phoneDigits}`}>
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Ask showroom
              </a>
            </Button>
          )}
          <Button
            className="ml-auto shrink-0 px-3 sm:ml-0 sm:px-4"
            disabled={compareIds.length < 2}
            aria-haspopup="dialog"
            onClick={(event) => openComparison(event, compareIds)}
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

      <Dialog open={compareProducts.length >= 2} onOpenChange={(open) => { if (!open) setOpenCompareIds([]); }}>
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
            className="vizora-table-scroll p-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink sm:p-5"
          >
            <table className="w-full table-fixed border-collapse text-left text-detail">
              <thead>
                <tr className="align-top">
                  <td className="w-20 sm:w-28" />
                  {compareProducts.map((product) => {
                    const image = getProductImage(product);
                    return (
                      <th key={product.id} scope="col" className="w-28 p-2 align-bottom sm:w-auto sm:p-3">
                        {image ? (
                          <img src={image.public_url} alt={image.alt_text ?? ""} className="aspect-[4/3] w-full rounded-control object-cover" />
                        ) : (
                          <div className="aspect-[4/3] rounded-control bg-surface-card" />
                        )}
                        <span className="mt-2 block break-words">{product.name}</span>
                        {product.sku && <span className="mt-1 block break-all text-caption font-normal text-body">{product.sku}</span>}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {([
                  ["Material", "material_type"],
                  ["Finish", "finish_color"],
                ] as const).map(([label, field]) => (
                  <tr key={field} className="border-t border-hairline align-top even:bg-surface-card">
                    <th scope="row" className="px-2 py-3 font-semibold sm:px-3">{label}</th>
                    {compareProducts.map((product) => (
                      <td key={product.id} className="px-2 py-3 text-body [overflow-wrap:anywhere] sm:px-3">{product[field] || "On request"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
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
  decision,
  pending,
  eventError,
  onRetry,
  retryDisabled,
  onDecision,
  discussed,
  inCompare,
  compareFull,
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
  decision: CustomerDecision;
  pending: boolean;
  eventError: string;
  onRetry?: () => void;
  retryDisabled: boolean;
  onDecision: (decision: CustomerDecision) => void;
  discussed: boolean;
  inCompare: boolean;
  compareFull: boolean;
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
      className={cn("grid min-w-0 grid-rows-[auto_1fr] overflow-hidden border bg-surface-soft", favorite ? "border-accent-border" : "border-hairline", compact ? "@container snap-start rounded-[5px]" : "rounded-panel shadow-xs")}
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

      <div className={cn("grid gap-3", compact ? "grid-rows-[1fr_auto] p-2.5 sm:p-3" : "grid-rows-[1fr_auto_auto] p-3 sm:p-4")}>
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="uppercase-label text-body">{product.sku}</p>
            {discussed && !compact ? (
              <Badge variant="accent" className="rounded-full px-[9px] py-0.5 text-caption leading-4">
                <CheckCircle2 className="mr-1 h-3 w-3" />
                Discussed
              </Badge>
            ) : null}
          </div>
          <ProductTitle className={cn("mt-1.5 font-semibold leading-snug break-words", compact ? "text-reading" : "text-h4")}>
            {product.name}
          </ProductTitle>
          <div className={cn("grid grid-cols-2 gap-2", compact ? "mt-2" : "mt-3 border-t border-hairline pt-3")}>
            <ComparisonLine label="Material" value={product.material_type} />
            <ComparisonLine label="Finish" value={product.finish_color} />
          </div>
          {compact && product.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {product.tags.map((tag) => (
                <Badge key={tag} variant="outline">{tag}</Badge>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            aria-pressed={favorite}
            className={cn(productToggle, "aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-ink")}
            disabled={pending}
            onClick={onFavorite}
          >
            <Heart className={cn("h-4 w-4", favorite && "fill-current", compact && "hidden @min-[14rem]:block")} aria-hidden="true" />
            {favorite ? "Saved" : "Save"}
          </Button>
          <Button
            variant="outline"
            aria-pressed={inCompare}
            aria-disabled={compareFull && !inCompare}
            className={cn(productToggle, "aria-disabled:cursor-not-allowed aria-disabled:opacity-50")}
            onClick={onCompare}
          >
            <Scale className={cn("h-4 w-4", compact ? "hidden @min-[14rem]:block" : "hidden")} aria-hidden="true" />
            Compare
          </Button>
        </div>

        {favorite && !compact && (
          <label className="grid gap-1 text-label font-medium text-body">
            Decision
            <select aria-label={`Decision for ${product.name}`} className="min-h-10 rounded-control border border-hairline bg-surface-card px-2"
              disabled={pending} value={decision} onChange={(event) => onDecision(event.target.value as CustomerDecision)}>
              {customerDecisions.map((option) => <option key={option} value={option}>{statusLabels[option]}</option>)}
            </select>
          </label>
        )}
        {eventError && <p role="alert" className="text-caption text-destructive">{eventError}</p>}
        {onRetry && <Button variant="outline" size="sm" disabled={retryDisabled} onClick={onRetry}>Retry change</Button>}

        {!compact && (
          <details className="border-t border-hairline">
            <summary className="min-h-11 cursor-pointer py-3 text-detail font-semibold text-body hover:text-ink">
              Details and notes{notes.length > 0 ? ` (${notes.length})` : ""}
            </summary>
            <div className="grid gap-3 pb-1">
              {product.description && <p className="text-reading text-body">{product.description}</p>}
              {product.tags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                {product.tags.map((tag) => <Badge key={tag} variant="outline" className="rounded-full px-[9px] py-0.5 text-caption leading-4">{tag}</Badge>)}
                </div>
              )}
              <Button variant="outline" aria-pressed={discussed} className={cn(productToggle, "justify-self-start px-3")} disabled={pending} onClick={onDiscussed}>
                <CheckCircle2 className="size-4" aria-hidden="true" />
                Discussed
              </Button>
              {notes.slice(-2).map((note, index) => (
                <p key={`${note}-${index}`} className="text-detail leading-6 break-words text-body">{note}</p>
              ))}
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <Textarea
                  value={noteDraft}
                  maxLength={10000}
                  onChange={(event) => onNoteDraftChange(event.target.value)}
                  aria-label={`Note for ${product.name}`}
                  placeholder="Add note"
                  className="min-h-12"
                />
                <Button size="icon" variant="outline" disabled={pending || !noteDraft.trim()} onClick={onAddNote} aria-label="Add note">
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
      <p className="mt-1 text-detail text-body-strong">{value || "On request"}</p>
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
