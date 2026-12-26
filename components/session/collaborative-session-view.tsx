"use client";

/* eslint-disable @next/next/no-img-element */

import { Card } from "@/components/ui/card";
import { Table } from "@/components/ui/table";
import { Select } from "@/components/ui/select";
import {
  CheckCircle2,
  Heart,
  ImageIcon,
  Maximize2,
  MessageCircle,
  Scale,
  Send,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EstimateRequestButton } from "./estimate-request";
import { ShareSelectionButton } from "@/components/session/share-selection-button";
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

// Customer-facing design language (from the Design Studio mockup), namespaced with --cs- so it
// cannot collide with the app's own tokens. The two greys are slightly darker than the mockup's
// #777 / #999 so small text stays readable (about 5.3:1 and 4.5:1 on white).
// The accent is slate, as in the mockup. The staff app uses tan (#957053). Change --cs-accent and
// --cs-accent-hover here if the customer page should match the staff app instead.
const studioTokens = {
  "--cs-page": "#fafafa",
  "--cs-surface": "#ffffff",
  "--cs-subtle": "#f5f4f2",
  "--cs-chip": "#f8f8f8",
  "--cs-stone": "#eeeae6",
  "--cs-ink": "#292826",
  "--cs-ink-active": "#000000",
  "--cs-body": "#6b6b6b",
  "--cs-muted": "#767676",
  "--cs-rule": "#e5e5e5",
  "--cs-row": "#eeeeee",
  "--cs-line": "#dddddd",
  "--cs-accent": "#5c6c88",
  "--cs-accent-hover": "#4d5c76",
  "--cs-ok-bg": "#eaf5e9",
  "--cs-ok-ink": "#4c8255",
  "--cs-shadow-panel": "0 15px 25px rgba(0, 0, 0, 0.06)",
  "--cs-shadow-chip": "0 10px 15px rgba(0, 0, 0, 0.07)",
} as CSSProperties;

const btn = "inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-[30px] px-4 text-[13px] font-medium transition-[background-color,border-color,color] duration-150 motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 sm:h-9 [&_svg]:size-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cs-accent)]";
const btnPrimary = `${btn} bg-[var(--cs-accent)] text-white hover:bg-[var(--cs-accent-hover)]`;
const btnDark = `${btn} bg-[var(--cs-ink)] text-white hover:bg-black`;
const btnOutline = `${btn} border border-[var(--cs-line)] bg-[var(--cs-surface)] text-[var(--cs-ink)] hover:bg-[var(--cs-subtle)]`;
const pill = "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[20px] border px-3.5 text-[13px] font-medium transition-colors duration-150 motion-reduce:transition-none sm:h-8 [&_svg]:size-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cs-accent)]";
const pillOn = "border-[var(--cs-ink-active)] bg-[var(--cs-surface)] text-[var(--cs-ink-active)]";
const pillOff = "border-[var(--cs-rule)] bg-[var(--cs-surface)] text-[var(--cs-body)] hover:border-[#bbbbbb] hover:text-[var(--cs-ink)]";
const panel = "rounded-[10px] border border-[var(--cs-rule)] bg-[var(--cs-surface)] shadow-[var(--cs-shadow-panel)]";
const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--cs-muted)]";
const chipBase = "inline-flex items-center gap-1 rounded-full px-[9px] py-0.5 text-[11px] font-semibold leading-4";

function getVisitorKey(token: string) {
  try {
    const storageKey = `${VISITOR_KEY}:${token}`;
    const existing = window.localStorage.getItem(storageKey);
    if (existing) return existing;
    const next = crypto.randomUUID();
    window.localStorage.setItem(storageKey, next);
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
  customerTab = "products",
  demoPath,
  embedded = false,
  setupDemo = false,
  onShortlistChange,
}: {
  bundle: CollaborativeSessionBundle;
  customerTab?: "products" | "shortlist" | "compare" | "notes";
  demoPath?: string;
  embedded?: boolean;
  setupDemo?: boolean;
  onShortlistChange?: (ids: string[]) => void;
}) {
  const { session, vendor, categories, products } = bundle;
  const [favoriteIds, setFavoriteIds] = useState(
    () => new Set(bundle.shortlistedProductIds),
  );
  const favoriteIdsRef = useRef(favoriteIds);
  const [discussedIds, setDiscussedIds] = useState(
    () => new Set(bundle.discussedProductIds),
  );
  const [requested, setRequested] = useState(bundle.requestedProductIds ?? []);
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
  const [shortlistFilter, setShortlistFilter] = useState(false);
  const shortlistOnly = customerTab === "shortlist" || (customerTab === "products" && shortlistFilter);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [openCompareIds, setOpenCompareIds] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>(bundle.comparisonProductIds ?? []);
  const [zoomProduct, setZoomProduct] = useState<SharedProduct | null>(null);
  const productList = useRef<HTMLElement>(null);
  const viewedProducts = useRef(new Set<string>());
  const dialogTrigger = useRef<HTMLButtonElement | null>(null);
  const shortlistedProducts = products.filter((product) => favoriteIds.has(product.id));
  const eligibleProducts = shortlistedProducts.filter(p => decisions[p.id] !== "excluded" && decisions[p.id] !== "alternative");
  const sampleSharePath = setupDemo && demoPath
    ? `${demoPath.split("?")[0]}?${new URLSearchParams({
      finishes: products.map(product => product.id).join(","),
      shortlist: shortlistedProducts.map(product => product.id).join(","),
    })}`
    : demoPath;
  const visibleProducts = shortlistOnly ? shortlistedProducts : products;
  const canCompareShortlist = shortlistedProducts.length >= 2 && shortlistedProducts.length <= MAX_COMPARE_PRODUCTS;
  const grouped = groupProducts(categories, visibleProducts);
  const activeGroup = grouped.find((group) => group.name === activeCategory) ?? grouped[0];
  const focusProduct =
    (focusId ? visibleProducts.find((product) => product.id === focusId) : undefined) ?? activeGroup?.products[0];
  const focusedId = focusProduct?.id;
  const summaryGroups = groupProducts(categories, shortlistedProducts);
  const categoryCount = groupProducts(categories, products).length;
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
        onShortlistChange?.([...favorites]);
        setDiscussedIds(new Set(state.discussedProductIds));
        setDecisions(state.decisionsByProduct);
        setRequested(state.requestedProductIds ?? []);
        setNotesByProduct(state.notesByProduct);
        setCompareIds(state.comparisonProductIds);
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
  }, [demoPath, endpoint, onShortlistChange]);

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

  async function requestEstimate(ids: string[], requestId: string) {
    if (writing.current || !navigator.onLine) return "Reconnect and try again.";
    writing.current = true;
    setPending({ __estimate__: true });
    try {
      await sendEvent({ requestId, eventType: "estimate_requested", metadata: { productIds: ids }, expectedVersion: version.current });
      setRequested(ids);
      await refreshSelection();
      return null;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        await refreshSelection();
        return "Your selections changed. Review the current list before sending again.";
      }
      if (error instanceof ApiError && error.status === 404) setUnavailable(true);
      return "We couldn’t confirm the request. Please try again.";
    } finally {
      writing.current = false;
      setPending({});
    }
  }

  function recordEvent(
    eventType: "product_viewed" | "compare_opened" | "session_opened",
    productId?: string,
    metadata: Record<string, unknown> = {},
    requestId = crypto.randomUUID(),
  ) {
    if (demoPath || !navigator.onLine) return;
    void sendEvent({ requestId, eventType, productId, metadata, visitorKey: getVisitorKey(session.share_token) }).catch((error) => {
      if (error instanceof ApiError && error.status === 404) setUnavailable(true);
    });
  }

  useEffect(() => {
    if (demoPath) return;
    sessionOpenId.current ??= crypto.randomUUID();
    recordEvent("session_opened", undefined, {}, sessionOpenId.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoPath, session.share_token]);

  // Embedded (staff) view: a product counts as viewed when its card is mostly on screen.
  useEffect(() => {
    if (demoPath || !embedded) return;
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
  }, [demoPath, embedded, products.length, shortlistOnly]);

  // Customer view: a product counts as viewed when it is shown in the main preview.
  useEffect(() => {
    if (demoPath || embedded || !focusedId) return;
    if (viewedProducts.current.has(focusedId)) return;
    viewedProducts.current.add(focusedId);
    recordEvent("product_viewed", focusedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoPath, embedded, focusedId]);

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
        requestId: crypto.randomUUID(), eventType, productId, metadata, visitorKey: getVisitorKey(session.share_token),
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
    if (next.length === compareIds.length && next.every((id, index) => id === compareIds[index])) return;
    if (demoPath) {
      setCompareIds(next);
      return;
    }
    if (queued.current["__comparison__"] || needsRefresh || checking) return;
    void submitAction("__comparison__", {
      input: {
        requestId: crypto.randomUUID(), eventType: "comparison_changed", metadata: { compareIds: next },
        visitorKey: getVisitorKey(session.share_token), expectedVersion: version.current,
      },
      onConfirmed: () => setCompareIds(next),
    });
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

  function chooseProduct(product: SharedProduct) {
    setActiveCategory(categoryName(categories, product));
    setFocusId(product.id);
  }

  function isPending(productId: string) {
    return Boolean(Object.keys(pending).length || checking || needsRefresh || queuedIds.includes(productId));
  }

  if (unavailable) return <UnavailableSession />;

  const dialogs = (
    <>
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
          <Table
            scrollLabel="Side-by-side products"
            scrollClassName="p-(--vizora-dialog-padding)"
            className="table-fixed border-collapse text-left"
          >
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
          </Table>
        </DialogContent>
      </Dialog>
    </>
  );

  // Embedded (staff) view keeps the compact carousel layout unchanged.
  if (embedded) {
    return (
      <div className="bg-surface-card text-ink">
        <section className="vizora-page-gutter border-b border-hairline bg-surface-soft py-4">
          <div>
            <div className="vizora-page-heading items-start">
              <div className="min-w-0 basis-[12ch]">
                <p className="uppercase-label text-body">{vendor.business_name}</p>
                <h2 className="mt-1 min-w-0 text-h3 font-semibold tracking-tight [overflow-wrap:anywhere]">
                  {session.title}
                </h2>
              </div>
              <ShareSelectionButton path={sampleSharePath} preview={setupDemo} />
            </div>

            {!demoPath && (
              <div className="mt-2 text-detail text-body">
                <p role="status">{offline ? "Offline. Changes are not saved." : checking ? "Checking latest selections…" : saveStatus}</p>
                {needsRefresh && <Button variant="outline" disabled={offline || checking} onClick={() => void refreshSelection()}>Refresh selections</Button>}
              </div>
            )}
            <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-detail">
              <SessionStat label="Products" value={products.length} />
              <SessionStat label="Shortlist" value={favoriteIds.size} />
            </dl>
          </div>
        </section>

        <section ref={productList} className="vizora-page-gutter grid min-w-0 gap-(--vizora-section-gap) py-(--vizora-page-top)">
          {grouped.length === 0 && (
            <div className="rounded-panel border border-hairline bg-surface-soft px-5 py-8 text-center">
              <p className="font-semibold">No products in this selection</p>
            </div>
          )}
          {grouped.map((group) => (
            <div key={group.name} className="grid min-w-0 gap-2.5">
              <h3 className="text-h4 font-semibold">{group.name}</h3>
              <div className="grid min-w-0 auto-cols-[minmax(14rem,86%)] grid-flow-col snap-x snap-mandatory gap-2.5 overflow-x-auto pb-2 @min-[33rem]:auto-cols-[44%] @min-[40rem]:auto-cols-auto @min-[40rem]:grid-flow-row @min-[40rem]:grid-cols-3 @min-[40rem]:gap-3 @min-[40rem]:overflow-visible @min-[40rem]:pb-0">
                {group.products.map((product) => (
                  <SessionProductCard
                    key={product.id}
                    product={product}
                    compact
                    prioritizeImage={product.id === products[0]?.id}
                    favorite={favoriteIds.has(product.id)}
                    decision={decisions[product.id] ?? "selected"}
                    pending={isPending(product.id)}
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

        <div className="vizora-page-gutter border-t border-hairline-strong bg-surface-soft py-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p role="status" className="basis-full text-reading text-body min-[481px]:basis-auto min-[481px]:flex-1">{compareHint}</p>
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
        {dialogs}
      </div>
    );
  }

  // Customer view: one stage, one chooser, one running summary.
  const focusImage = focusProduct ? getProductImage(focusProduct) : undefined;
  const focusFavorite = focusProduct ? favoriteIds.has(focusProduct.id) : false;
  const focusInCompare = focusProduct ? compareIds.includes(focusProduct.id) : false;
  const focusNotes = focusProduct ? notesByProduct[focusProduct.id] ?? [] : [];
  const focusDraft = focusProduct ? noteDrafts[focusProduct.id] ?? "" : "";
  const focusPending = focusProduct ? isPending(focusProduct.id) : false;
  const focusError = focusProduct ? eventError[focusProduct.id] ?? "" : "";
  const focusDiscussed = focusProduct ? discussedIds.has(focusProduct.id) : false;
  const shortlistProgress = categoryCount ? Math.round((summaryGroups.length / categoryCount) * 100) : 0;
  const page = "vizora-page [--vizora-page-limit:90rem]";

  if (customerTab === "compare") {
    const selectedProducts = compareIds
      .map((id) => products.find((product) => product.id === id))
      .filter((product): product is SharedProduct => Boolean(product));

    return (
      <main style={studioTokens} className="customer-selection min-h-svh bg-[var(--cs-page)] pb-10 text-[14px] leading-[1.5] text-[var(--cs-ink)]">
        <section className={cn(page, "space-y-6 py-6 sm:py-8")}>
          <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--cs-rule)] pb-5">
            <div className="min-w-0">
              <p className={eyebrow}>Compare options</p>
              <h1 className="mt-1 text-[25px] font-semibold tracking-[-0.6px] sm:text-[30px]">Compare products</h1>
              <p className="mt-2 text-[13px] text-[var(--cs-body)]">Choose up to {MAX_COMPARE_PRODUCTS} products from this session to review side by side.</p>
            </div>
          </header>

          {selectedProducts.length > 0 ? (
            <section aria-label="Selected comparison products" className="grid grid-cols-1 gap-4 min-[481px]:grid-cols-2 xl:grid-cols-3">
              {selectedProducts.map((product) => {
                const image = getProductImage(product);
                return (
                  <article key={product.id} className="relative rounded-[10px] border border-[var(--cs-rule)] bg-white p-4 shadow-[var(--cs-shadow-panel)]">
                    <button type="button" onClick={() => toggleCompare(product.id)} aria-label={`Remove ${product.name} from comparison`} className="absolute right-6 top-6 z-10 rounded-full border border-[var(--cs-rule)] bg-white px-3 py-1 text-xs text-[var(--cs-body)] hover:text-[var(--cs-ink)]">Remove</button>
                    {image ? <img src={image.public_url} alt={image.alt_text ?? product.name} className="mb-4 aspect-[3/2] w-full rounded-lg object-cover" /> : <div className="mb-4 aspect-[3/2] rounded-lg bg-[var(--cs-stone)]" />}
                    <h2 className="pr-20 font-semibold">{product.name}</h2>
                    {product.sku && <p className="mt-1 text-xs text-[var(--cs-muted)]">SKU: {product.sku}</p>}
                    <div className="mt-4 divide-y divide-[var(--cs-row)] border-t border-[var(--cs-row)]">
                      <ComparisonLine label="Material" value={product.material_type} />
                      <ComparisonLine label="Finish" value={product.finish_color} />
                      <ComparisonLine label="Category" value={categoryName(categories, product)} />
                    </div>
                  </article>
                );
              })}
            </section>
          ) : (
            <div className={cn(panel, "px-5 py-8 text-center text-[13px] text-[var(--cs-body)]")}>{compareHint}</div>
          )}

          <section className={cn(panel, "p-4 sm:p-5")}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div><h2 className="font-semibold">Available products</h2><p className="mt-1 text-xs text-[var(--cs-body)]">Select two or three to compare.</p></div>
              <span className="text-xs tabular-nums text-[var(--cs-muted)]">{compareIds.length} / {MAX_COMPARE_PRODUCTS} selected</span>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {products.map((product) => {
                const image = getProductImage(product);
                const selected = compareIds.includes(product.id);
                return <li key={product.id} className="min-w-0"><button type="button" aria-pressed={selected} disabled={compareFull && !selected} onClick={() => toggleCompare(product.id)} className={cn("w-full overflow-hidden rounded-lg border bg-white text-left transition-colors disabled:opacity-50", selected ? "border-[var(--cs-ink)] ring-1 ring-[var(--cs-ink)]" : "border-[var(--cs-rule)] hover:border-[#aaa]")}>
                  {image ? <img src={image.public_url} alt="" className="aspect-[4/3] w-full object-cover" /> : <span className="block aspect-[4/3] bg-[var(--cs-stone)]" />}
                  <span className="block p-3"><span className="block truncate text-xs font-semibold">{product.name}</span><span className="mt-1 block truncate text-[11px] text-[var(--cs-body)]">{product.finish_color || product.material_type || "Product details"}</span></span>
                </button></li>;
              })}
            </ul>
          </section>
        </section>
      </main>
    );
  }

  if (customerTab === "notes") {
    return (
      <main style={studioTokens} className="customer-selection min-h-svh bg-[var(--cs-page)] pb-10 text-[14px] leading-[1.5] text-[var(--cs-ink)]">
        <section className={cn(page, "space-y-5 py-6 sm:py-8")}>
          <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--cs-rule)] pb-5">
            <div><p className={eyebrow}>Session discussion</p><h1 className="mt-1 text-[25px] font-semibold tracking-[-0.6px] sm:text-[30px]">Notes</h1><p className="mt-2 text-[13px] text-[var(--cs-body)]">Questions and notes saved against products in this session.</p></div>
          </header>
          <div className="grid gap-4">
            {products.map((product) => {
              const notes = notesByProduct[product.id] ?? [];
              const draft = noteDrafts[product.id] ?? "";
              const discussed = discussedIds.has(product.id);
              const pendingProduct = isPending(product.id);
              const image = getProductImage(product);
              return <article key={product.id} className={cn(panel, "grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(16rem,1.35fr)] sm:p-5")}>
                <div className="flex min-w-0 items-start gap-3">
                  {image ? <img src={image.public_url} alt="" className="size-16 shrink-0 rounded-lg object-cover" /> : <span className="size-16 shrink-0 rounded-lg bg-[var(--cs-stone)]" />}
                  <div className="min-w-0"><h2 className="break-words font-semibold">{product.name}</h2><p className="mt-1 text-xs text-[var(--cs-body)]">{[product.material_type, product.finish_color].filter(Boolean).join(" · ") || categoryName(categories, product)}</p><button type="button" aria-pressed={discussed} disabled={pendingProduct} onClick={() => toggleDiscussed(product.id)} className={cn(pill, "mt-3", discussed ? pillOn : pillOff)}><CheckCircle2 />{discussed ? "Discussed" : "Mark discussed"}</button></div>
                </div>
                <div className="grid content-start gap-3">
                  {notes.length ? <div className="grid gap-2">{notes.map((note, index) => <p key={`${product.id}-${index}`} className="whitespace-pre-wrap break-words rounded-lg border border-[var(--cs-rule)] bg-[var(--cs-chip)] p-3 text-[13px] leading-6 text-[var(--cs-body)]">{note}</p>)}</div> : <p className="text-xs text-[var(--cs-muted)]">No notes for this product yet.</p>}
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]"><Textarea value={draft} maxLength={10000} onChange={(event) => setNoteDrafts((current) => ({ ...current, [product.id]: event.target.value }))} aria-label={`Note for ${product.name}`} placeholder="Write a question or note for the showroom…" className="min-h-20 resize-y" /><button type="button" className={cn(btnDark, "self-end")} disabled={pendingProduct || !draft.trim()} onClick={() => addNote(product.id)}><Send />Add note</button></div>
                  {eventError[product.id] && <p role="alert" className="text-xs text-[var(--destructive,#b04a4a)]">{eventError[product.id]}</p>}
                </div>
              </article>;
            })}
          </div>
        </section>
      </main>
    );
  }


  return (
    <main
      style={studioTokens}
      className="customer-selection min-h-svh bg-[var(--cs-page)] pb-[calc(var(--vizora-space-10)+var(--vizora-safe-bottom))] text-[14px] leading-[1.5] text-[var(--cs-ink)]"
    >
      {!demoPath && (offline || checking || saveStatus || needsRefresh) && (
        <div className={cn(page, "flex flex-wrap items-center gap-3 border-b border-[var(--cs-rule)] py-2 text-[12px] text-[var(--cs-body)]")}>
          <p role="status" className="min-w-0 flex-1">
            {offline ? "Offline. Changes are waiting to be sent." : checking ? "Syncing latest selections…" : saveStatus}
          </p>
          {needsRefresh && <button type="button" className={btnOutline} disabled={offline || checking} onClick={() => void refreshSelection()}>Refresh selections</button>}
          {queuedIds.includes("__comparison__") && <button type="button" className={btnOutline} disabled={offline || checking || needsRefresh || Boolean(Object.keys(pending).length)} onClick={() => { const action = queued.current["__comparison__"]; if (action) void submitAction("__comparison__", action); }}>Retry comparison</button>}
        </div>
      )}


      <section ref={productList} aria-label="Product selection workspace" className={cn(page, "py-5 sm:py-7")}>
        {/* Workspace navigation */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className={eyebrow}>Customer workspace</p>
            <h1 className="mt-1 text-h1 font-semibold tracking-[-0.6px]">Design Studio</h1>
            <p className="mt-1 text-reading text-[var(--cs-body)]">Explore products, review details and save your preferred options.</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-pressed={!shortlistOnly}
              onClick={() => setShortlistFilter(false)}
              className={cn(pill, !shortlistOnly ? pillOn : pillOff)}
            >
              All products
              <span className="tabular-nums">{products.length}</span>
            </button>
            <button
              type="button"
              aria-pressed={shortlistOnly}
              onClick={() => setShortlistFilter(true)}
              className={cn(pill, shortlistOnly ? pillOn : pillOff)}
            >
              <Heart aria-hidden="true" />
              Shortlist
              <span className="tabular-nums">{shortlistedProducts.length}</span>
            </button>
          </div>
        </div>

        {!demoPath && bundle.canRequestEstimate && (eligibleProducts.length > 0 || requested.length > 0) && (
          <div className={cn(panel, "mb-4 flex flex-wrap items-center justify-between gap-3 p-4")}>
            <div className="min-w-0 flex-1 basis-56">
              <h2 className="text-h4 font-semibold">{requested.length ? "Your estimate request" : "Ready for pricing?"}</h2>
              <p className="text-detail text-[var(--cs-body)]">{requested.length ? "Changing your shortlist won’t change the request you sent." : "Ask for prices on any shortlisted items you’re considering."}</p>
            </div>
            <EstimateRequestButton
              products={eligibleProducts}
              previous={requested} showroom={vendor.business_name}
              disabled={offline || checking || needsRefresh || queuedIds.length > 0 || Object.keys(pending).length > 0}
              send={requestEstimate}
            />
          </div>
        )}
        {grouped.length === 0 || !focusProduct || !activeGroup ? (
          <div className={cn(panel, "grid min-h-64 place-items-center px-5 py-12 text-center")}>
            <div className="max-w-sm">
              <div className="mx-auto grid size-12 place-items-center rounded-full bg-[var(--cs-subtle)]">
                <Heart className="size-5 text-[var(--cs-muted)]" />
              </div>
              <h2 className="mt-4 text-[17px] font-semibold">
                {shortlistOnly ? "Your shortlist is empty" : "No products available"}
              </h2>
              <p className="mt-2 text-[13px] text-[var(--cs-body)]">
                {shortlistOnly
                  ? "Save products while browsing. Your choices will appear here for review."
                  : "There are no products in this selection yet."}
              </p>
              {shortlistOnly && (
                <button
                  type="button"
                  className={cn(btnPrimary, "mt-4")}
                  onClick={() => setShortlistFilter(false)}
                >
                  Browse products
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
            {/* Main product workspace */}
            <div className="min-w-0 space-y-4">
              {/* Category selector */}
              {!shortlistOnly && (
                <div className="flex min-w-0 items-center gap-2 overflow-x-auto pb-1">
                  {grouped.map((group) => {
                    const active = group.name === activeGroup.name;
                    const selectedCount = group.products.filter((product) =>
                      favoriteIds.has(product.id)
                    ).length;

                    return (
                      <button
                        key={group.name}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setActiveCategory(group.name);
                          setFocusId(null);
                        }}
                        className={cn(
                          "inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border px-3.5 text-[13px] transition-colors",
                          active
                            ? "border-[var(--cs-ink)] bg-[var(--cs-ink)] text-white"
                            : "border-[var(--cs-rule)] bg-white text-[var(--cs-body)] hover:border-[#bcbcbc] hover:text-[var(--cs-ink)]"
                        )}
                      >
                        {group.name}
                        <span className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                          active ? "bg-white/15 text-white" : "bg-[var(--cs-subtle)]"
                        )}>
                          {selectedCount}/{group.products.length}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Main preview */}
              <article className={cn(panel, "overflow-hidden")}>
                <div className="relative bg-[var(--cs-stone)]">
                  <div className="relative aspect-[16/10] max-h-[58svh] w-full overflow-hidden sm:aspect-[16/9] sm:max-h-[620px]">
                    {focusImage ? (
                      <img
                        key={focusProduct.id}
                        src={focusImage.public_url}
                        alt={focusImage.alt_text ?? focusProduct.name}
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="grid h-full place-items-center text-[var(--cs-muted)]">
                        <ImageIcon className="size-9" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  <div className="absolute left-3 top-3 flex flex-wrap gap-2 sm:left-4 sm:top-4">
                    <span className="rounded-md border border-white/70 bg-white/95 px-3 py-1.5 text-[11px] font-semibold shadow-sm">
                      {categoryName(categories, focusProduct)}
                    </span>
                    {focusFavorite && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--cs-ink)] px-3 py-1.5 text-[11px] font-medium text-white">
                        <Heart className="size-3 fill-current" />
                        Shortlisted
                      </span>
                    )}
                  </div>

                  {focusImage && (
                    <button
                      type="button"
                      aria-label={`Zoom ${focusProduct.name} image`}
                      aria-haspopup="dialog"
                      className="absolute right-3 top-3 grid size-10 place-items-center rounded-lg border border-white/80 bg-white/95 shadow-sm hover:bg-white sm:right-4 sm:top-4"
                      onClick={(event) => {
                        dialogTrigger.current = event.currentTarget;
                        setZoomProduct(focusProduct);
                      }}
                    >
                      <Maximize2 className="size-4" aria-hidden="true" />
                    </button>
                  )}

                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/20 to-transparent px-4 pb-4 pt-16 sm:px-5 sm:pb-5">
                    <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-white/75">
                      Currently viewing
                    </p>
                    <h2 className="mt-1 break-words text-[19px] font-semibold leading-tight text-white sm:text-[24px]">
                      {focusProduct.name}
                    </h2>
                    <p className="mt-1 text-[12px] text-white/80">
                      {[focusProduct.material_type, focusProduct.finish_color].filter(Boolean).join(" · ") || "Product details on request"}
                    </p>
                  </div>
                </div>

              </article>

              {/* Product options */}
              {!shortlistOnly && (
                <section className={cn(panel, "p-4 sm:p-5")}>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-[15px] font-semibold">Product options</h3>
                      <p className="mt-0.5 text-[12px] text-[var(--cs-body)]">
                        Select a product to view its details.
                      </p>
                    </div>
                    <span className="text-[12px] tabular-nums text-[var(--cs-muted)]">
                      {activeGroup.products.length} options
                    </span>
                  </div>

                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {activeGroup.products.map((product) => {
                      const focused = product.id === focusProduct.id;
                      const shortlisted = favoriteIds.has(product.id);
                      const image = getProductImage(product);

                      return (
                        <li key={product.id} className="min-w-0">
                          <button
                            type="button"
                            aria-pressed={focused}
                            aria-label={`View ${product.name}`}
                            onClick={() => setFocusId(product.id)}
                            className={cn(
                              "group block w-full overflow-hidden rounded-lg border text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cs-accent)]",
                              focused
                                ? "border-[var(--cs-ink)] ring-1 ring-[var(--cs-ink)]"
                                : "border-[var(--cs-rule)] hover:border-[#a8a8a8]"
                            )}
                          >
                            <span className="relative block aspect-[4/3] overflow-hidden bg-[var(--cs-subtle)]">
                              {image ? (
                                <img
                                  loading="lazy"
                                  decoding="async"
                                  src={image.public_url}
                                  alt=""
                                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.025]"
                                />
                              ) : (
                                <span className="grid h-full place-items-center text-[var(--cs-muted)]">
                                  <ImageIcon className="size-5" />
                                </span>
                              )}
                              {shortlisted && (
                                <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-white shadow-sm">
                                  <Heart className="size-3.5 fill-current text-[var(--cs-accent)]" />
                                  <span className="sr-only">Shortlisted</span>
                                </span>
                              )}
                              {focused && (
                                <span className="absolute bottom-2 left-2 rounded bg-[var(--cs-ink)] px-2 py-1 text-[10px] font-medium text-white">
                                  Viewing
                                </span>
                              )}
                            </span>
                            <span className="block min-w-0 p-2.5">
                              <span className="block line-clamp-2 break-words text-[12px] font-semibold leading-snug">
                                {product.name}
                              </span>
                              <span className="mt-1 block truncate text-[11px] text-[var(--cs-muted)]">
                                {product.finish_color || product.material_type || "View details"}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              {/* Discussion and notes */}
              <section className={cn(panel, "p-4 sm:p-5")}>
                <div className="flex items-start gap-3">
                  <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--cs-subtle)]">
                    <MessageCircle className="size-4 text-[var(--cs-body)]" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold">Discuss this selection</h3>
                    <p className="mt-0.5 text-[12px] text-[var(--cs-body)]">
                      Share questions or notes about {focusProduct.name}.
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid gap-3">
                  <button
                    type="button"
                    aria-pressed={focusDiscussed}
                    disabled={focusPending}
                    onClick={() => toggleDiscussed(focusProduct.id)}
                    className={cn(
                      pill,
                      "justify-self-start",
                      focusDiscussed ? pillOn : pillOff
                    )}
                  >
                    <CheckCircle2 />
                    {focusDiscussed ? "Marked as discussed" : "We’ve discussed this"}
                  </button>

                  {focusNotes.length > 0 && (
                    <div className="grid gap-2">
                      <p className={eyebrow}>Previous notes</p>
                      {focusNotes.map((note, index) => (
                        <div key={`${note}-${index}`} className="rounded-lg border border-[var(--cs-rule)] bg-[var(--cs-chip)] p-3">
                          <p className="whitespace-pre-wrap break-words text-[13px] leading-6 text-[var(--cs-body)]">
                            {note}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <Textarea
                      value={focusDraft}
                      maxLength={10000}
                      onChange={(event) =>
                        setNoteDrafts((current) => ({
                          ...current,
                          [focusProduct.id]: event.target.value,
                        }))
                      }
                      aria-label={`Note for ${focusProduct.name}`}
                      placeholder="Write a question or note for the showroom…"
                      className="min-h-20 resize-y"
                    />
                    <button
                      type="button"
                      className={cn(btnDark, "self-end")}
                      disabled={focusPending || !focusDraft.trim()}
                      onClick={() => addNote(focusProduct.id)}
                    >
                      <Send />
                      Add note
                    </button>
                  </div>
                </div>
              </section>
            </div>

            {/* Decision summary */}
            <aside className="min-w-0 space-y-4 xl:sticky xl:top-4">
              <section className={cn(panel, "p-4 sm:p-5")}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className={eyebrow}>Product inspector</p>
                    <h2 className="mt-1 break-words text-[18px] font-semibold">{focusProduct.name}</h2>
                    {focusProduct.sku && <p className="mt-1 break-all text-xs text-[var(--cs-muted)]">SKU: {focusProduct.sku}</p>}
                  </div>
                  {focusDiscussed && <span className={cn(chipBase, "shrink-0 bg-[var(--cs-ok-bg)] text-[var(--cs-ok-ink)]")}><CheckCircle2 className="size-3" />Discussed</span>}
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 border-y border-[var(--cs-row)] py-4">
                  <div className="min-w-0"><dt className="text-[11px] text-[var(--cs-muted)]">Material</dt><dd className="mt-1 break-words text-[13px] font-semibold">{focusProduct.material_type || "On request"}</dd></div>
                  <div className="min-w-0"><dt className="text-[11px] text-[var(--cs-muted)]">Finish</dt><dd className="mt-1 break-words text-[13px] font-semibold">{focusProduct.finish_color || "On request"}</dd></div>
                  <div className="col-span-2 min-w-0"><dt className="text-[11px] text-[var(--cs-muted)]">Category</dt><dd className="mt-1 break-words text-[13px] font-semibold">{categoryName(categories, focusProduct)}</dd></div>
                </dl>

                {focusProduct.description && <p className="mt-4 text-[13px] leading-6 text-[var(--cs-body)]">{focusProduct.description}</p>}
                {focusProduct.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{focusProduct.tags.map((tag) => <span key={tag} className="rounded-md border border-[var(--cs-rule)] bg-white px-2.5 py-1 text-[11px] text-[var(--cs-body)]">{tag}</span>)}</div>}

                <div className="mt-4 grid gap-2">
                  <button type="button" aria-pressed={focusFavorite} disabled={focusPending} onClick={() => toggleFavorite(focusProduct.id)} className={focusFavorite ? btnPrimary : btnDark}><Heart className={cn(focusFavorite && "fill-current")} />{focusFavorite ? "Saved" : "Save to shortlist"}</button>
                  <button type="button" aria-pressed={focusInCompare} aria-disabled={compareFull && !focusInCompare} onClick={() => toggleCompare(focusProduct.id)} className={cn(btnOutline, focusInCompare && "border-[var(--cs-ink)] bg-[var(--cs-subtle)]", "aria-disabled:cursor-not-allowed aria-disabled:opacity-50")}><Scale />{focusInCompare ? "Added to compare" : "Add to compare"}</button>
                </div>
                {focusFavorite && <label className="mt-4 grid gap-1.5 text-xs font-semibold text-[var(--cs-body)]">Your decision<Select aria-label={`Decision for ${focusProduct.name}`} disabled={focusPending} value={decisions[focusProduct.id] ?? "selected"} onChange={(event) => changeDecision(focusProduct.id, event.target.value as CustomerDecision)}>{customerDecisions.map((option) => <option key={option} value={option}>{statusLabels[option]}</option>)}</Select></label>}
                {focusError && <p role="alert" className="mt-3 text-xs text-[var(--destructive,#b04a4a)]">{focusError}</p>}
                {queuedIds.includes(focusProduct.id) && <button type="button" className={cn(btnOutline, "mt-3 w-full")} disabled={offline || checking || needsRefresh || Boolean(Object.keys(pending).length)} onClick={() => { const action = queued.current[focusProduct.id]; if (action) void submitAction(focusProduct.id, action); }}>Retry change</button>}
              </section>

              <section className={cn(panel, "overflow-hidden")}>
                <div className="border-b border-[var(--cs-rule)] p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className={eyebrow}>Your selections</p>
                      <h2 className="mt-1 text-[18px] font-semibold tracking-[-0.3px]">
                        Decision summary
                      </h2>
                    </div>
                    <span className="grid size-10 place-items-center rounded-full bg-[var(--cs-subtle)] text-[14px] font-semibold tabular-nums">
                      {shortlistedProducts.length}
                    </span>
                  </div>

                  <div className="mt-4">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-[var(--cs-body)]">Categories covered</span>
                      <span className="font-semibold tabular-nums">
                        {summaryGroups.length} / {categoryCount}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label="Categories with a shortlisted product"
                      aria-valuemin={0}
                      aria-valuemax={categoryCount}
                      aria-valuenow={summaryGroups.length}
                      className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--cs-row)]"
                    >
                      <div
                        className="h-full rounded-full bg-[var(--cs-accent)] transition-[width]"
                        style={{ width: `${shortlistProgress}%` }}
                      />
                    </div>
                  </div>
                </div>

                {shortlistedProducts.length === 0 ? (
                  <div className="px-5 py-7 text-center">
                    <Heart className="mx-auto size-6 text-[var(--cs-muted)]" />
                    <p className="mt-3 text-[13px] font-semibold">Nothing shortlisted yet</p>
                    <p className="mt-1 text-[12px] leading-5 text-[var(--cs-body)]">
                      Add products as you explore. Your shortlist will become your decision summary.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--cs-row)]">
                    {summaryGroups.map((group) => (
                      <div key={group.name} className="p-4">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <h3 className="text-[12px] font-semibold">{group.name}</h3>
                          <span className="text-[11px] text-[var(--cs-muted)]">
                            {group.products.length} selected
                          </span>
                        </div>
                        <ul className="grid gap-2">
                          {group.products.map((product) => {
                            const image = getProductImage(product);
                            const active = product.id === focusProduct.id;

                            return (
                              <li key={product.id}>
                                <button
                                  type="button"
                                  onClick={() => chooseProduct(product)}
                                  aria-current={active ? "true" : undefined}
                                  className={cn(
                                    "grid w-full grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border p-2 text-left transition-colors",
                                    active
                                      ? "border-[var(--cs-accent)] bg-[var(--cs-subtle)]"
                                      : "border-transparent hover:border-[var(--cs-rule)] hover:bg-[var(--cs-chip)]"
                                  )}
                                >
                                  <span className="aspect-square overflow-hidden rounded-md bg-[var(--cs-stone)]">
                                    {image && (
                                      <img
                                        src={image.public_url}
                                        alt=""
                                        loading="lazy"
                                        className="h-full w-full object-cover"
                                      />
                                    )}
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block truncate text-[12px] font-semibold">
                                      {product.name}
                                    </span>
                                    <span className="mt-1 block truncate text-[11px] text-[var(--cs-body)]">
                                      {statusLabels[decisions[product.id] ?? "selected"]}
                                    </span>
                                  </span>
                                  <span className="text-[var(--cs-muted)]">
                                    {/* <Icon name="chevron-right" /> */}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border-t border-[var(--cs-rule)] bg-[var(--cs-chip)] p-4">
                  <div className="flex items-center justify-between gap-3 text-[12px]">
                    <span className="text-[var(--cs-body)]">Products selected</span>
                    <span className="font-semibold tabular-nums">
                      {shortlistedProducts.length} / {products.length}
                    </span>
                  </div>
                  {canCompareShortlist && (
                    <button
                      type="button"
                      className={cn(btnDark, "mt-3 w-full")}
                      aria-haspopup="dialog"
                      onClick={(event) =>
                        openComparison(event, shortlistedProducts.map((product) => product.id))
                      }
                    >
                      <Scale />
                      Compare shortlisted products
                    </button>
                  )}
                </div>
              </section>

              {phoneDigits && (
                <section className={cn(panel, "p-4")}>
                  <div className="flex items-center gap-3">
                    <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--cs-subtle)]">
                      <MessageCircle className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[13px] font-semibold">Need help deciding?</h3>
                      <p className="mt-0.5 text-[11px] text-[var(--cs-body)]">
                        Contact the showroom directly.
                      </p>
                    </div>
                  </div>
                  <a
                    href={`https://wa.me/${phoneDigits}`}
                    className={cn(btnOutline, "mt-3 w-full")}
                  >
                    <MessageCircle />
                    Ask the showroom
                  </a>
                </section>
              )}
            </aside>
          </div>
        )}
      </section>

      {dialogs}
    </main>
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
    <Card asChild className={cn(favorite && "border-accent-border", compact && "rounded-[5px] shadow-none")}>
      <article
        data-product-id={product.id}
        className={cn("grid min-w-0 grid-rows-[auto_1fr] overflow-hidden", compact && "@container snap-start")}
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

        <div className={cn("grid gap-3", compact ? "grid-rows-[1fr_auto] p-3" : "grid-rows-[1fr_auto_auto] p-(--vizora-card-padding)")}>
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
              <Select aria-label={`Decision for ${product.name}`}
                disabled={pending} value={decision} onChange={(event) => onDecision(event.target.value as CustomerDecision)}>
                {customerDecisions.map((option) => <option key={option} value={option}>{statusLabels[option]}</option>)}
              </Select>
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
    </Card>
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

function categoryName(categories: Pick<Category, "id" | "name">[], product: SharedProduct) {
  return (
    (product.category_id && categories.find((category) => category.id === product.category_id)?.name) ||
    "Uncategorized"
  );
}

function groupProducts(categories: Pick<Category, "id" | "name">[], products: SharedProduct[]) {
  const groups = new Map<string, { name: string; products: SharedProduct[] }>();

  for (const product of products) {
    const name = categoryName(categories, product);
    groups.set(name, {
      name,
      products: [...(groups.get(name)?.products ?? []), product],
    });
  }

  return Array.from(groups.values());
}
