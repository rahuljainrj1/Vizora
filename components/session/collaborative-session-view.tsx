"use client";

/* eslint-disable @next/next/no-img-element */

import { useMemo } from "react";
import { KitchenReview, useKitchenAssets } from "./kitchen-review";
import Link from "next/link";
import studio from "./customer/studio.module.css";
import { choiceGroups, comparisonSummary } from "@/lib/customer-choices";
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
import { RailPreview } from "@/components/sessions/rail-preview";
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

const btn = "inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-[30px] px-4 text-[13px] font-medium transition-[background-color,border-color,color] duration-150 motion-reduce:transition-none disabled:pointer-events-none disabled:opacity-50 desktop:h-9 [&_svg]:size-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cs-accent)]";
const customerLabels = { ...statusLabels, selected: "Shortlisted", undecided: "Still deciding", alternative: "Request alternative" };
const btnPrimary = `${btn} bg-[var(--cs-accent)] text-white hover:bg-[var(--cs-accent-hover)]`;
const btnDark = `${btn} bg-[var(--cs-ink)] text-white hover:bg-black`;
const btnOutline = `${btn} border border-[var(--cs-line)] bg-[var(--cs-surface)] text-[var(--cs-ink)] hover:bg-[var(--cs-subtle)]`;
const pill = "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[20px] border px-3.5 text-[13px] font-medium transition-colors duration-150 motion-reduce:transition-none desktop:h-8 [&_svg]:size-3.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cs-accent)]";
const pillOn = "border-[var(--cs-ink-active)] bg-[var(--cs-surface)] text-[var(--cs-ink-active)]";
const pillOff = "border-[var(--cs-rule)] bg-[var(--cs-surface)] text-[var(--cs-body)] hover:border-[#bbbbbb] hover:text-[var(--cs-ink)]";
const panel = "rounded-[10px] border border-[var(--cs-rule)] bg-[var(--cs-surface)] shadow-[var(--cs-shadow-panel)]";
const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--cs-muted)]";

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
  prerequisite?: SessionEventInput;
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
  customerTab?: "products" | "shortlist" | "compare" | "notes" | "estimates";
  demoPath?: string;
  embedded?: boolean;
  setupDemo?: boolean;
  onShortlistChange?: (ids: string[]) => void;
}) {
  const { session, vendor } = bundle;
  const {categories,products}=useMemo(()=>{
    const plan=bundle.design?.kitchen;
    if(!plan)return bundle;
    const roles=new Map(plan.parts.filter(p=>p.role!=="Other").map(p=>[p.id,p.role]));
    return {
      categories:[...bundle.categories,...Array.from(new Set(roles.values()),role=>({id:"kitchen-"+role,name:role}))],
      products:bundle.products.map(p=>roles.has(p.id)?{...p,category_id:"kitchen-"+roles.get(p.id)}:p)
    };
  },[bundle]);
  const kitchenAssets=useKitchenAssets(bundle.session.share_token,!demoPath&&!embedded&&bundle.design?.kitchen?bundle.design.version:undefined,bundle.kitchenAssets);
  const [kitchenIndex,setKitchenIndex]=useState(0);
  const [approval, setApproval] = useState(bundle.designApproval);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [approving, setApproving] = useState(false);
  const [approvalError, setApprovalError] = useState("");
  const [favoriteIds, setFavoriteIds] = useState(
    () => new Set(bundle.shortlistedProductIds),
  );
  const favoriteIdsRef = useRef(favoriteIds);
  const [discussedIds, setDiscussedIds] = useState(
    () => new Set(bundle.discussedProductIds),
  );
  const [requested, setRequested] = useState(bundle.requestedProductIds ?? []);
  const [recommended, setRecommended] = useState(bundle.recommendedProductIds ?? []);
  const [pendingOnly, setPendingOnly] = useState(false);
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
  const choices = choiceGroups(shortlistedProducts, decisions);
  const showPending = pendingOnly && choices.pending.length > 0;
  const eligibleProducts = shortlistedProducts.filter(p => bundle.measuredQuantities?.[p.id] !== "Reference only" && decisions[p.id] !== "excluded" && decisions[p.id] !== "alternative");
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
  const comparisonBusy = isPending("__comparison__");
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
        setApproval(state.designApproval);
        if (state.recommendedProductIds) setRecommended(state.recommendedProductIds);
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
    return parsed.data.data.selectionVersion;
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
    if (demoPath || embedded || customerTab !== "products" || shortlistOnly || !focusedId) return;
    if (viewedProducts.current.has(focusedId)) return;
    viewedProducts.current.add(focusedId);
    recordEvent("product_viewed", focusedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoPath, embedded, focusedId, customerTab, shortlistOnly]);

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
      // A decision requires an existing shortlist entry. Retry only the unfinished step.
      if (action.prerequisite) {
        const receipt = demoPath ? version.current : await sendEvent(action.prerequisite);
        action.input.expectedVersion = receipt;
        delete action.prerequisite;
        if (receipt >= version.current) {
          version.current = receipt;
          applyFavorite(productId, true);
        }
      }
      const receipt = demoPath ? version.current : await sendEvent(action.input);
      const retried = Boolean(queued.current[productId]);
      delete queued.current[productId];
      const direct = ["comparison_changed", "product_shortlisted", "product_decision"].includes(action.input.eventType);
      if (receipt >= version.current) {
        if (direct) version.current = receipt;
        if (direct && action.input.eventType !== "comparison_changed") setApproval(undefined);
        action.onConfirmed();
      }
      if (!demoPath && (!direct || retried || receipt < version.current)) await refreshSelection();
      setSaveStatus("Saved");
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
    applyChange: () => void,
    afterSave?: () => void,
  ) {
    if (queued.current[productId] || needsRefresh || checking) return;
    void submitAction(productId, {
      prerequisite: eventType === "product_decision" && !favoriteIdsRef.current.has(productId) ? {
        requestId: crypto.randomUUID(), eventType: "product_shortlisted", productId,
        metadata: { selected: true }, visitorKey: getVisitorKey(session.share_token), expectedVersion: version.current,
      } : undefined,
      input: {
        requestId: crypto.randomUUID(), eventType, productId, metadata, visitorKey: getVisitorKey(session.share_token),
        expectedVersion: eventType === "note_added" ? undefined : version.current,
      },
      onConfirmed: () => {
        if (demoPath || eventType === "product_shortlisted" || eventType === "product_decision") applyChange();
        afterSave?.();
      },
    });
  }

  function toggleFavorite(productId: string) {
    const selected = !favoriteIds.has(productId);
    saveSelection(productId, "product_shortlisted", { selected }, () => applyFavorite(productId, selected));
  }

  function applyFavorite(productId: string, selected: boolean) {
    const next = new Set(favoriteIdsRef.current);
    if (selected) next.add(productId);
    else next.delete(productId);
    favoriteIdsRef.current = next;
    setFavoriteIds(next);
    if (!selected) setDecisions(current => ({ ...current, [productId]: "selected" }));
    onShortlistChange?.([...next]);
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
    if (comparisonBusy || writing.current) return;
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

  function chooseProduct(product: SharedProduct,force=false) {
    const stage = productList.current?.querySelector("[data-preview]");
    if (stage && (force || stage.getBoundingClientRect().bottom < 190 || stage.getBoundingClientRect().top>window.innerHeight)) {
      stage.scrollIntoView({ block: "center" });
    }
    setActiveCategory(categoryName(categories, product));
    setFocusId(product.id);
  }

  function isPending(productId: string) {
    return Boolean(Object.keys(pending).length || checking || needsRefresh || queuedIds.includes(productId));
  }

  if (unavailable) return <UnavailableSession />;

  const decision = (product: SharedProduct) => <Select aria-label={`Decision for ${product.name}`} disabled={isPending(product.id)}
    value={decisions[product.id] ?? "selected"} onChange={event => changeDecision(product.id,event.target.value as CustomerDecision)}>
    {customerDecisions.map(option => <option key={option} value={option}>{customerLabels[option]}</option>)}
  </Select>;

  const recommendation = (product: SharedProduct) => recommended.includes(product.id)
    ? <span className="mt-1 block text-caption font-semibold text-accent">Showroom pick</span> : null;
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
              {comparisonSummary(compareProducts)}
            </DialogDescription>
          </DialogHeader>
          <Table
            scrollLabel="Side-by-side products"
            scrollClassName="p-(--vizora-dialog-padding)"
            className="table-fixed border-collapse text-left" style={{ minWidth: 96 + 166 * compareProducts.length }}
          >
            <thead>
              <tr className="align-top">
                <td className="w-20 sm:w-28" />
                {compareProducts.map((product) => {
                  const image = getProductImage(product);
                  return (
                    <th key={product.id} scope="col" className="p-2 align-bottom sm:p-3">
                      {image ? (
                        <img src={image.public_url} alt={image.alt_text ?? ""} className="aspect-[4/3] w-full rounded-control object-cover" />
                      ) : (
                        <div className="aspect-[4/3] rounded-control bg-surface-card" />
                      )}
                      <span className="mt-2 block break-words">{product.name}</span>
                      {recommendation(product)}
                      {customerSku(product.sku) && <span className="mt-1 block break-all text-caption font-normal text-body">{customerSku(product.sku)}</span>}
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
              {!embedded && <tr className="border-t border-hairline">
                <th scope="row" className="p-2">Your choice</th>
                {compareProducts.map(product => <td key={product.id} className="p-2 align-top">
                  {favoriteIds.has(product.id) ? decision(product) :
                    <Button variant="outline" disabled={isPending(product.id)} onClick={() => toggleFavorite(product.id)}>Save</Button>}
                  {eventError[product.id] && <p role="alert">{eventError[product.id]}</p>}
                </td>)}
              </tr>}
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
  const page = "vizora-page [--vizora-page-limit:90rem]";

  const syncStatus = !demoPath && (offline || checking || saveStatus || needsRefresh || eventError.__comparison__) && (
        <div className={cn(page, "flex flex-wrap items-center gap-3 border-b border-[var(--cs-rule)] py-2 text-[12px] text-[var(--cs-body)]")}>
          <p role="status" className="min-w-0 flex-1">
            {offline ? "Offline. Changes are waiting to be sent." : checking ? "Syncing latest selections…" : saveStatus}
          </p>
          {needsRefresh && <button type="button" className={btnOutline} disabled={offline || checking} onClick={() => void refreshSelection()}>Refresh selections</button>}
          {eventError.__comparison__ && <p role="alert" className="text-danger">{eventError.__comparison__}</p>}
          {queuedIds.includes("__comparison__") && <button type="button" className={btnOutline} disabled={offline || checking || needsRefresh || Boolean(Object.keys(pending).length)} onClick={() => { const action = queued.current["__comparison__"]; if (action) void submitAction("__comparison__", action); }}>Retry comparison</button>}
        </div>
      );

  function confirmation(product: SharedProduct) {
    const confirmed = decisions[product.id] === "confirmed";
    const details = [product.name, product.finish_color, customerSku(product.sku)].filter(Boolean).join(" · ");
    return <div className="mt-3 grid min-w-0 gap-2">
      {confirmed && <p role="status" className="text-sm [overflow-wrap:anywhere]">
        <strong>Confirmed · {details}</strong><br />
        Review pricing with your showroom. No order has been placed.
      </p>}
      <button type="button" className={cn(confirmed ? btnOutline : btnPrimary, "w-full")}
        disabled={isPending(product.id)} onClick={() => changeDecision(product.id, confirmed ? "selected" : "confirmed")}>
        {confirmed ? "Undo confirmation" : "Confirm this choice"}
      </button>
      {queuedIds.includes(product.id) && <button type="button" className={btnOutline}
        disabled={offline || checking || needsRefresh || Boolean(Object.keys(pending).length)}
        onClick={() => { const action = queued.current[product.id]; if (action) void submitAction(product.id, action); }}>
        Retry change
      </button>}
    </div>;
  }

  if (customerTab === "compare") {
    const selectedProducts = compareIds
      .map((id) => products.find((product) => product.id === id))
      .filter((product): product is SharedProduct => Boolean(product));

    return (
      <main style={studioTokens} className="customer-selection min-h-svh bg-[var(--cs-page)] pb-10 text-[14px] leading-[1.5] text-[var(--cs-ink)]">
        {syncStatus}
        <section className={cn(page, "space-y-6 py-6 sm:py-8")}>
          <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--cs-rule)] pb-5">
            <div className="min-w-0">
              <p className={eyebrow}>Compare options</p>
              <h1 className="mt-1 text-[25px] font-semibold tracking-[-0.6px] sm:text-[30px]">Compare products</h1>
              <p className="mt-2 text-[13px] text-[var(--cs-body)]">Choose up to {MAX_COMPARE_PRODUCTS} products from this session to review side by side.</p>
            </div>
          </header>

          {selectedProducts.length >= 2 && <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">{comparisonSummary(selectedProducts)}</p>
            <Link className={btnOutline} href={`/session/${session.share_token}/shortlist`}>Review shortlist</Link>
          </div>}
          {selectedProducts.length > 0 ? (
            <section aria-label="Selected comparison products" className="grid grid-cols-1 gap-4 min-[481px]:grid-cols-2 xl:grid-cols-3">
              {selectedProducts.map((product) => {
                const image = getProductImage(product);
                return (
                  <article key={product.id} className="relative rounded-[10px] border border-[var(--cs-rule)] bg-white p-4 shadow-[var(--cs-shadow-panel)]">
                    <button type="button" disabled={comparisonBusy} onClick={() => toggleCompare(product.id)} aria-label={`Remove ${product.name} from comparison`} className="absolute right-6 top-6 z-10 rounded-full border border-[var(--cs-rule)] bg-white px-3 py-1 text-xs text-[var(--cs-body)] hover:text-[var(--cs-ink)]">Remove</button>
                    {image ? <img src={image.public_url} alt={image.alt_text ?? product.name} className="mb-4 aspect-[3/2] w-full rounded-lg object-cover" /> : <div className="mb-4 aspect-[3/2] rounded-lg bg-[var(--cs-stone)]" />}
                    <h2 className="font-medium [overflow-wrap:anywhere]">{product.name}</h2>
                    {recommendation(product)}
                    <p className="mt-1 text-xs text-[var(--cs-body)]">{favoriteIds.has(product.id) ? customerLabels[decisions[product.id] ?? "selected"] : "Under review"}</p>
                    {customerSku(product.sku) && <p className="mt-1 text-xs text-[var(--cs-muted)]">SKU: {customerSku(product.sku)}</p>}
                    <div className="mt-4 divide-y divide-[var(--cs-row)] border-t border-[var(--cs-row)]">
                      {bundle.measuredQuantities?.[product.id] && <ComparisonLine label="Planned quantity" value={bundle.measuredQuantities[product.id]} />}
                      <ComparisonLine label="Material" value={product.material_type} />
                      <ComparisonLine label="Finish" value={product.finish_color} />
                      {product.category_id && <ComparisonLine label="Category" value={categoryName(categories, product)} />}
                    </div>
                    <button className={cn(btnOutline, "mt-4 w-full")} aria-pressed={favoriteIds.has(product.id)}
                      disabled={isPending(product.id)} onClick={() => toggleFavorite(product.id)}>
                      <Heart className={favoriteIds.has(product.id) ? "fill-current" : undefined} />
                      {favoriteIds.has(product.id) ? "Shortlisted" : "Save to shortlist"}
                    </button>
                    {confirmation(product)}
                    {favoriteIds.has(product.id) && <div className="mt-2">{decision(product)}</div>}
                    {eventError[product.id] && <p role="alert" className="mt-2 text-xs text-danger">{eventError[product.id]}</p>}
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
                return <li key={product.id} className="min-w-0"><button type="button" aria-pressed={selected} disabled={comparisonBusy || (compareFull && !selected)} onClick={() => toggleCompare(product.id)} className={cn("w-full overflow-hidden rounded-lg border bg-white text-left transition-colors disabled:opacity-50", selected ? "border-[var(--cs-ink)] ring-1 ring-[var(--cs-ink)]" : "border-[var(--cs-rule)] hover:border-[#aaa]")}>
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
        {syncStatus}
        <section className={cn(page, "space-y-5 py-6 sm:py-8")}>
          <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--cs-rule)] pb-5">
            <div><p className={eyebrow}>Session discussion</p><h1 className="mt-1 text-[25px] font-semibold tracking-[-0.6px] sm:text-[30px]">Notes</h1><p className="mt-2 text-[13px] text-[var(--cs-body)]">Questions and notes saved against products in this session.</p></div>
          </header>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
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
                  {notes.length ? <div className="grid gap-2">{notes.map((note, index) => <p key={`${product.id}-${index}`} className="whitespace-pre-wrap break-words rounded-lg border border-[var(--cs-rule)] bg-[var(--cs-chip)] p-3 text-[13px] leading-6 text-[var(--cs-body)]">{note.replace(/^Kitchen [a-f0-9]{8} · /i,"")}</p>)}</div> : <p className="text-xs text-[var(--cs-muted)]">No notes for this product yet.</p>}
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


  const base = `/session/${session.share_token}`;
  const design = !demoPath && !embedded ? bundle.design : undefined;
  const remaining = design?.lines.filter(line => !choices.confirmed.includes(line.id)).length ?? 0;
  const approved = design && approval?.version === design.version && !remaining;
  const blocked = offline || checking || needsRefresh || queuedIds.length > 0 || Object.keys(pending).length > 0;
  async function approveDesign() {
    if (!design || approved || remaining || blocked || writing.current || !bundle.canRequestEstimate) return;
    writing.current = true;
    setApproving(true);
    setApprovalError("");
    try {
      const receipt = await sendEvent({ requestId: crypto.randomUUID(), eventType: "design_approved",
        expectedVersion: version.current, metadata: { version: design.version } });
      version.current = Math.max(version.current, receipt);
      if (await refreshSelection()) setReviewOpen(false);
      else setApprovalError("Refresh the page to verify approval.");
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) setUnavailable(true);
      else setApprovalError(error instanceof ApiError && error.status === 409
        ? "The design or selections changed. Reload the page to review the latest version."
        : "Approval couldn’t be verified. Reload the page before trying again.");
    } finally {
      writing.current = false;
      setApproving(false);
    }
  }
  const reviewControl = design && <div className="grid min-w-0 gap-2 text-detail">
    <p role="status" className="font-medium">{approved ? design.kitchen?"Proposal approved":"Design approved" : design.kitchen?"Kitchen design":"Railing design"}</p>
    {approved ? <p>Changing a component decision will require fresh approval.</p>
      : remaining > 0 && <p>Confirm {remaining} more {remaining === 1 ? "component" : "components"} to approve the complete design.</p>}
    <Button variant={approved || remaining ? "outline" : "ink"} onClick={() => {
      setKitchenIndex(0);
      setReviewOpen(true);
      setApprovalError("");
    }}>{approved ? "View approved design" : design.kitchen?"Review proposed kitchen":"Review complete design"}</Button>
  </div>;
  const requestControl = !demoPath && bundle.canRequestEstimate && (eligibleProducts.length > 0 || requested.length > 0) ? (
    <EstimateRequestButton products={eligibleProducts} confirmed={choices.confirmed} previous={requested} showroom={vendor.business_name}
      disabled={offline || checking || needsRefresh || queuedIds.length > 0 || Object.keys(pending).length > 0}
      send={requestEstimate} />
  ) : null;
  const browse = demoPath
    ? <button type="button" className={btnPrimary} onClick={() => setShortlistFilter(false)}>Browse products</button>
    : <Link className={btnPrimary} href={base}>Browse products</Link>;
  const compareSaved = canCompareShortlist && <button type="button" className={btnOutline} aria-haspopup="dialog"
    onClick={event => openComparison(event, shortlistedProducts.map(product => product.id))}><Scale />Compare selections</button>;
  return (
    <main style={studioTokens} className="customer-selection min-h-svh bg-[var(--cs-page)] pb-10 text-[14px] leading-normal text-[var(--cs-ink)]">
      {syncStatus}
      {design && <Dialog open={reviewOpen} onOpenChange={open => { if (!approving) setReviewOpen(open); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto p-(--vizora-dialog-padding) [overflow-wrap:anywhere]">
          <DialogHeader className="p-0 pe-8">
            <DialogTitle>{approved ? design.kitchen?"Approved kitchen design":"Approved railing design" : "Review complete design"}</DialogTitle>
            <DialogDescription>{session.title}</DialogDescription>
          </DialogHeader>
          {design.geometry?<RailPreview plan={design.geometry} lines={design.lines}/>:<KitchenReview approved={!!approved} {...kitchenAssets} design={design} index={kitchenIndex} select={setKitchenIndex}/>}
          {design.kitchen&&<strong>Proposed kitchen measurements and products</strong>}
          <p className="whitespace-pre-line text-detail">{design.measurements}</p>
          <ul className="divide-y divide-hairline text-detail">
            {design.lines.map(line => <li key={line.id} className="grid gap-1 py-3">
              <strong>{line.name}{customerSku(line.sku) && line.sku !== line.name ? " · " + line.sku : ""}</strong>
              <span>{[line.finish || "Finish unspecified", line.quantity, line.basis].filter(Boolean).join(" · ")}</span>
              <span>{choices.confirmed.includes(line.id) ? "Confirmed" : "Needs confirmation"}</span>
            </li>)}
          </ul>
          {approved ? <p role="status">Approved on {new Date(approval.at).toLocaleString("en-IN")}</p>
            : !bundle.canRequestEstimate ? <p>This session is closed for approval.</p>
            : design.kitchen&&kitchenIndex!==0?<Button variant="outline" onClick={()=>setKitchenIndex(0)}>Return to proposed kitchen</Button>
            : remaining ? <Link className={btnOutline} href={base} onClick={e=>{setReviewOpen(false);if(design.kitchen&&customerTab==="products"){e.preventDefault();const next=products.find(p=>!choices.confirmed.includes(p.id));if(next)chooseProduct(next);}}}>Review components</Link>
            : <>
              <p className="text-detail">{vendor.business_name} will see your approval of these measurements and components. Prices and orders are separate. Verify dimensions on site before installation.</p>
              {approvalError ? <><p role="alert" className="text-danger">{approvalError}</p>
                <Button onClick={()=>window.location.reload()}>Reload design</Button></>
                : <Button variant="ink" disabled={blocked || approving} onClick={approveDesign}>{approving ? "Saving approval…" : "Approve complete design"}</Button>}
            </>}
        </DialogContent>
      </Dialog>}

      <section ref={productList} aria-label="Product selection workspace" className={cn(page,"py-5 desktop:py-7")}>
        {customerTab==="products"&&design?.kitchen&&!reviewOpen&&!shortlistOnly&&<section className={cn(panel,"mb-6 grid min-w-0 gap-4 p-3 min-[481px]:p-5")}>
          <h1 id="kitchen-review" className="scroll-mt-24 text-lg font-medium min-[481px]:text-2xl">Your kitchen</h1>
          <KitchenReview approved={!!approved} {...kitchenAssets} design={design} index={kitchenIndex} select={setKitchenIndex} blocked={blocked}
            reviewProduct={id=>{const p=products.find(item=>item.id===id);if(p)chooseProduct(p,true);}}
            save={(id,note,done)=>saveSelection(id,"note_added",{note},()=>{},done)}
            notes={Object.values(notesByProduct).flat().filter(n=>n.startsWith("Kitchen "))}
            error={Object.values(eventError).find(Boolean)}/>
          {reviewControl}
        </section>}
        {customerTab === "estimates" ? (
          <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-8 rounded-[16px] bg-[#211322] p-5 text-white [overflow-wrap:anywhere] min-[481px]:p-8 desktop:grid-cols-[1fr_1.25fr] desktop:p-12">
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] justify-items-start gap-4">
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs">{vendor.business_name}</span>
              <h1 className="text-[32px] font-medium leading-tight tracking-tight">{requested.length ? "Your estimate request" : "Request an estimate"}</h1>
              <p className="max-w-sm text-[15px] text-white/80">{!bundle.canRequestEstimate ? "Contact the showroom to discuss pricing for this selection." : requested.length
                ? "Your request is with the showroom. Shortlist changes won’t update it until you send a new request."
                : eligibleProducts.length ? "Choose the products you want priced. The showroom will send a separate link to review the estimate."
                : "Save products in Design Studio to request pricing. Excluded items and requests for alternatives are left out."}</p>
              <Link href={eligibleProducts.length ? base + "/shortlist" : base} className={btnOutline}>{eligibleProducts.length ? "Review selections" : "Explore products"}</Link>
            </div>
            <section className="min-w-0 rounded-xl bg-[var(--cs-chip)] p-5 text-[var(--cs-ink)] sm:p-7">
              <h2 className="text-lg font-medium">{session.title}</h2>
              <p className="mb-4 text-xs text-[var(--cs-body)]">{requested.length ? "Last request" : "Ready for pricing"}</p>
              <ul className="divide-y divide-[var(--cs-rule)] border-y border-[var(--cs-rule)]">
                {(requested.length ? products.filter(item => requested.includes(item.id)) : eligibleProducts).map(item =>
                  <li key={item.id} className="flex flex-wrap justify-between gap-2 py-3"><strong className="font-medium">{item.name}</strong>
                    <span className="text-[var(--cs-body)]">{item.finish_color || categoryName(categories,item)}</span></li>)}
              </ul>
              <div className="mt-5">{requestControl || <p>{bundle.canRequestEstimate ? "No items ready for pricing." : "Contact the showroom for pricing."}</p>}</div>
            </section>
          </div>
        ) : shortlistOnly ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 [overflow-wrap:anywhere]">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div><h1 className="text-2xl font-medium tracking-tight">Shortlisted materials</h1>
                <p className="mt-1 text-[var(--cs-body)]">{shortlistedProducts.length} shortlisted · {session.title}</p></div>
              <div className="flex flex-wrap gap-2">{compareSaved}{requestControl}
                {demoPath ? browse : <Link className={btnOutline} href={base}>All products ({products.length})</Link>}</div>
            </header>
            {reviewControl && <section className={cn(panel,"p-4")}>{reviewControl}</section>}
            {shortlistedProducts.length > 0 && <div className={cn(panel,"flex flex-wrap items-center justify-between gap-3 p-4")}>
              <p role="status" className="text-detail">{[
                choices.confirmed.length + " confirmed", choices.pending.length + " still deciding",
                choices.alternatives.length > 0 && choices.alternatives.length + " awaiting alternatives",
                choices.excluded.length > 0 && choices.excluded.length + " excluded",
              ].filter(Boolean).join(" · ")}</p>
              <div className="flex flex-wrap gap-2">
                {choices.pending.length > 0 && <button className={btnOutline} aria-pressed={showPending}
                  onClick={() => setPendingOnly(!showPending)}>{showPending ? "Show all" : "Review undecided"}</button>}
                {choices.pending.length >= 2 && choices.pending.length <= MAX_COMPARE_PRODUCTS &&
                  choices.pending.length !== shortlistedProducts.length && <button className={btnOutline}
                  onClick={event => openComparison(event, choices.pending)}>Compare undecided</button>}
                {shortlistedProducts.length > MAX_COMPARE_PRODUCTS && !demoPath &&
                  <Link href={base + "/compare"} className={btnOutline}>Compare options</Link>}
              </div>
            </div>}
            {!shortlistedProducts.length && <div className={cn(panel,"grid justify-items-center gap-4 p-10 text-center")}><Heart /><h2>Your shortlist is empty</h2>{!demoPath && browse}</div>}
            <ul className="grid min-w-0 gap-4 min-[481px]:grid-cols-2 desktop:grid-cols-4">
              {shortlistedProducts.filter(product => !showPending || choices.pending.includes(product.id)).map(product => {
                const image = getProductImage(product);
                return <li key={product.id} className={cn(panel,"grid min-w-0 content-start gap-3 p-3")}>
                  <button className="relative aspect-square overflow-hidden rounded-md bg-[var(--cs-stone)]" aria-label={`Zoom ${product.name} image`} disabled={!image}
                    onClick={event => {dialogTrigger.current = event.currentTarget; setZoomProduct(product);}}>
                    {image ? <img className="size-full object-cover" src={image.public_url} alt={image.alt_text || product.name} loading="lazy" /> : <ImageIcon className="mx-auto" />}
                  </button>
                  <div><h2 className="font-medium">{product.name}</h2><p className="text-xs text-[var(--cs-body)]">{[categoryName(categories,product),product.material_type,product.finish_color].filter(Boolean).join(" · ")}</p></div>
                  {design?.lines.find(line=>line.id===product.id)?.finish && <p className="text-detail">Finish · {design.lines.find(line=>line.id===product.id)?.finish}</p>}
                  {bundle.measuredQuantities?.[product.id] && <p className="text-xs text-[var(--cs-body)]">{bundle.measuredQuantities[product.id]==="Reference only" ? "Reference only · Excluded from pricing" : "Planned quantity · "+bundle.measuredQuantities[product.id]}</p>}
                  {recommendation(product)}
                  {confirmation(product)}
                  {decision(product)}
                  <div className="flex flex-wrap gap-2">
                    <button className={btnOutline} disabled={isPending(product.id)} onClick={() => toggleFavorite(product.id)}>Remove</button>
                    <button className={btnOutline} aria-pressed={compareIds.includes(product.id)} disabled={comparisonBusy || (compareFull && !compareIds.includes(product.id))} onClick={() => toggleCompare(product.id)}>{compareIds.includes(product.id) ? "In comparison" : "Compare"}</button>
                  </div>
                  {eventError[product.id] && <p role="alert">{eventError[product.id]}</p>}
                </li>;
              })}
            </ul>
          </div>
        ) : !focusProduct || !activeGroup ? (
          <div className={cn(panel,"p-10 text-center")}>No products available in this selection yet.</div>
        ) : (
          <div className={studio.workspace}>
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
              <h1 className="sr-only">Design Studio</h1>
              {design?.kitchen&&!shortlistOnly&&<a className="inline-flex py-2 text-detail underline" href="#kitchen-review">Back to kitchen</a>}
              <div className="flex min-w-0 items-center justify-between gap-3">
                <div className="flex min-w-0 gap-2 overflow-x-auto py-1" role="group" aria-label="Product options">
                  {activeGroup.products.map((product,index) => <button key={product.id} className={cn(pill,product.id === focusProduct.id ? pillOn : pillOff)}
                    aria-pressed={product.id === focusProduct.id} onClick={() => chooseProduct(product)}>
                    Option {index < 26 ? String.fromCharCode(65+index) : index+1} · <span className="max-w-36 truncate">{product.name || product.finish_color}</span>
                      {recommendation(product)}
                  </button>)}
                </div>
                {demoPath ? <button className={btnOutline} onClick={() => setShortlistFilter(true)}>{shortlistedProducts.length} shortlisted</button>
                  : <Link href={base + "/shortlist"} className="shrink-0 text-xs text-[var(--cs-body)] hover:underline">{shortlistedProducts.length} shortlisted</Link>}
              </div>
              <article className={cn(panel,"p-2 min-[481px]:p-4")}>
                <div data-preview className={studio.stage}>
                  {focusImage ? <img key={focusProduct.id} src={focusImage.public_url} alt={focusImage.alt_text || focusProduct.name} className={studio.stageImage} />
                    : <div className="grid h-full place-items-center text-[var(--cs-muted)]"><ImageIcon size={36}/></div>}
                  <span className="absolute left-3 top-3 flex max-w-[70%] items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-medium">
                    <span className="size-1.5 shrink-0 rounded-full bg-[var(--cs-accent)]" /><span className="truncate">{activeGroup.name}{focusProduct.finish_color && " · " + focusProduct.finish_color}</span>
                  </span>
                  {focusImage && <button className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-white shadow-sm" aria-label={`Zoom ${focusProduct.name} image`}
                    onClick={event => { dialogTrigger.current = event.currentTarget; setZoomProduct(focusProduct); }}><Maximize2 size={16}/></button>}
                  <div className={studio.material}>
                    {focusImage && <img src={focusImage.public_url} alt="" />}
                    <div className="min-w-0"><h2 className="truncate font-medium">{focusProduct.name}</h2>
                      <p className="truncate text-xs text-[var(--cs-body)]">{[focusProduct.material_type,focusProduct.finish_color].filter(Boolean).join(" · ") || activeGroup.name}</p>
                    </div>
                  </div>
                </div>
              </article>
              <div className={studio.strip} role="group" aria-label="Configuration options">
                {activeGroup.products.map(product => {
                  const image = getProductImage(product);
                  const active = product.id === focusProduct.id;
                  return <button key={product.id} onClick={() => chooseProduct(product)} aria-label={`View ${product.name}`} aria-pressed={active}
                    className={cn("min-w-0 overflow-hidden rounded-[10px] border bg-white p-2 text-left",active ? "border-[var(--cs-ink)] ring-1 ring-[var(--cs-ink)]" : "border-[var(--cs-rule)]")}>
                    {image ? <img src={image.public_url} alt="" loading="lazy" className="aspect-[23/14] w-full rounded-md object-cover" /> : <span className="block aspect-[23/14] rounded-md bg-[var(--cs-stone)]" />}
                    <span className="mt-2 flex items-center justify-between gap-1"><span className="truncate font-medium">{product.name}</span>{favoriteIds.has(product.id) && <Heart size={14} className="shrink-0 fill-current text-[var(--cs-accent)]"/>}</span>
                    <span className="block truncate text-xs text-[var(--cs-body)]">{product.finish_color || product.material_type || activeGroup.name}</span>
                  </button>;
                })}
              </div>
            </div>
            <aside className={cn(studio.controls,"grid min-w-0 gap-4")}>
              <section className={cn(panel,"min-w-0 p-4 sm:p-5")}>
                <header className="flex items-center justify-between gap-3"><h2 className="text-base font-medium">Finish</h2><span className="truncate text-xs text-[var(--cs-body)]">{activeGroup.name}</span></header>
                <div className="my-4 flex gap-1 overflow-x-auto border-b border-[var(--cs-row)] pb-3" role="group" aria-label="Categories">
                  {grouped.map(group => <button key={group.name} aria-pressed={group.name === activeGroup.name} onClick={() => chooseProduct(group.products[0])}
                    className="min-h-11 shrink-0 rounded-md px-3 text-[13px] text-[var(--cs-body)] aria-pressed:bg-[var(--cs-subtle)] aria-pressed:text-black desktop:min-h-8">{group.name}</button>)}
                </div>
                {recommendation(focusProduct)}
                <div className={studio.swatches} role="group" aria-label="Finishes">
                  {activeGroup.products.map(product => {
                    const image = getProductImage(product);
                    return <button className="min-w-0" key={product.id} aria-label={`Preview ${product.name}${recommended.includes(product.id) ? ", showroom pick" : ""}`} aria-pressed={product.id === focusProduct.id} onClick={() => chooseProduct(product)}>
                      <span className={studio.swatch}>{image ? <img src={image.public_url} alt="" loading="lazy" /> : <ImageIcon size={18}/>}</span>
                      <span className="mt-1.5 block truncate text-xs" title={product.name}>{product.name || product.finish_color}</span>
                    </button>;
                  })}
                </div>
                <details className="mt-4 border-t border-[var(--cs-row)] pt-3 text-xs text-[var(--cs-body)]">
                  <summary className="cursor-pointer">{activeGroup.products.length} options · Product details</summary>
                  <p className="mt-2">{[customerSku(focusProduct.sku),focusProduct.material_type,focusProduct.finish_color].filter(Boolean).join(" · ")}</p>
                  <p>{focusProduct.description}</p><p>{focusProduct.tags.join(" · ")}</p>
                </details>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" aria-pressed={focusFavorite} disabled={focusPending} onClick={() => toggleFavorite(focusProduct.id)} className={cn(focusFavorite ? btnDark : btnPrimary,"grow")}><Heart className={cn(focusFavorite && "fill-current")} />{focusFavorite ? "Shortlisted" : "Save to shortlist"}</button>
                  <button type="button" aria-pressed={focusInCompare} disabled={comparisonBusy || (compareFull && !focusInCompare)} aria-disabled={comparisonBusy || (compareFull && !focusInCompare)} onClick={() => toggleCompare(focusProduct.id)} className={cn(btnOutline, "grow", focusInCompare && "border-[var(--cs-ink)] bg-[var(--cs-subtle)]", "aria-disabled:cursor-not-allowed aria-disabled:opacity-50")}><Scale />{focusInCompare ? "Added to compare" : "Add to compare"}</button>
                </div>
                {confirmation(focusProduct)}
                {focusFavorite && <label className="mt-4 grid gap-1.5 text-xs font-semibold text-[var(--cs-body)]">Your decision{decision(focusProduct)}</label>}
                {focusError && <p role="alert" className="mt-3 text-xs text-[var(--destructive,#b04a4a)]">{focusError}</p>}

              </section>
              <section className={cn(panel,"min-w-0 p-4 sm:p-5")}>
                <header className="flex items-center justify-between gap-2"><h2 className="text-base font-medium">Selection summary</h2><span className="text-xs text-[var(--cs-body)]">{shortlistedProducts.length} shortlisted</span></header>
                <div className="my-3 max-h-64 divide-y divide-[var(--cs-row)] overflow-y-auto border-y border-[var(--cs-rule)]">
                  {!shortlistedProducts.length && <p className="py-4 text-[13px] text-[var(--cs-body)]">Save your preferred options to compare them or request pricing.</p>}
                  {shortlistedProducts.map(product => <button key={product.id} onClick={() => chooseProduct(product)} className="flex w-full items-center justify-between gap-3 py-3 text-left text-[13px]">
                    <span className="min-w-0"><span className="block truncate font-medium">{categoryName(categories,product)}</span><span className="block truncate text-xs text-[var(--cs-body)]">{product.name}</span></span>
                    <span className="shrink-0 text-xs">{customerLabels[decisions[product.id] ?? "selected"]}</span>
                  </button>)}
                </div>
                {reviewControl && <div className="mb-3">{reviewControl}</div>}
                <div className="flex flex-wrap items-center gap-2">{compareSaved}{requestControl}</div>
                {phoneDigits && <a className="mt-2 inline-flex min-h-11 items-center gap-2 text-[13px] text-[var(--cs-accent)]" href={`https://wa.me/${phoneDigits}`}><MessageCircle size={16}/>Ask the showroom</a>}
              </section>
            </aside>
            <div className={studio.discussion}>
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
                            {note.replace(/^Kitchen [a-f0-9]{8} · /i,"")}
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
              <p className="uppercase-label text-body">{customerSku(product.sku)}</p>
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
              disabled={pending || (compareFull && !inCompare)}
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
                {customerDecisions.map((option) => <option key={option} value={option}>{customerLabels[option]}</option>)}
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
                  <p key={`${note}-${index}`} className="text-detail leading-6 break-words text-body">{note.replace(/^Kitchen [a-f0-9]{8} · /i,"")}</p>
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
    "Showroom range"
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

function customerSku(value?:string|null){return value&& !/^VIZ-[a-f0-9-]{8,}$/i.test(value)?value:null;}
