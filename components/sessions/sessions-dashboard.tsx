"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import {
  Archive,
  ChevronLeft,
  Check,
  Clock3,
  Copy,
  CopyPlus,
  ExternalLink,
  Eye,
  Heart,
  MessageCircle,
  MessageSquareText,
  MoreHorizontal,
  NotebookPen,
  Package,
  Plus,
  RotateCcw,
  Search,
  UsersRound,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useCopyToClipboard, useToast } from "@/components/app/toast";
import {
  EmptyState,
  ErrorState,
  WorkspaceLoading,
} from "@/components/app/workspace-feedback";
import { WorkspaceSplitView } from "@/components/app/workspace-split-view";
import {
  isSessionSchemaMissing,
  SessionMigrationNotice,
} from "@/components/sessions/session-migration-notice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/option-select";
import { apiFetch } from "@/lib/client-api";
import { useInvalidateWorkspaceQueries, useSessionsQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type {
  CustomerSession,
  CustomerSessionSummary,
  ProductWithImages,
  SessionEvent,
} from "@/lib/types";

const statusOptions = [
  { value: "active", label: "Active" },
  { value: "archived", label: "Archived" },
  { value: "all", label: "All sessions" },
];

const activityLabels: Record<SessionEvent["event_type"], string> = {
  session_opened: "Session opened",
  product_viewed: "Product viewed",
  product_shortlisted: "Shortlist updated",
  compare_opened: "Comparison opened",
  note_added: "Note added",
  discussed: "Discussion updated",
  revisit: "Customer returned",
};

export function SessionsDashboard({ appUrl, initialStatus = "active", initialSessionId }: {
  appUrl: string;
  initialStatus?: "active" | "all";
  initialSessionId?: string;
}) {
  const {
    data = null,
    error: loadError,
    isLoading,
    refetch,
  } = useSessionsQuery();
  const invalidateWorkspaceQueries = useInvalidateWorkspaceQueries();
  const { pushToast } = useToast();
  const { copy, copiedKey } = useCopyToClipboard();
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const lastSelectedRow = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState<string>(initialStatus);
  const [selectedId, setSelectedId] = useState<string | null>(initialSessionId ?? null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] =
    useState<CustomerSessionSummary | null>(null);

  const filteredSessions = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return (data?.sessions ?? [])
      .filter((session) => {
        const matchesStatus = status === "all" || session.status === status;
        const matchesQuery = normalized
          ? [
              session.title,
              session.customer_name ?? "",
              session.products.map((product) => product.name).join(" "),
              session.products.map((product) => product.sku).join(" "),
            ]
              .join(" ")
              .toLowerCase()
              .includes(normalized)
          : true;
        return matchesStatus && matchesQuery;
      })
      .sort(
        (first, second) =>
          new Date(second.updated_at).getTime() -
          new Date(first.updated_at).getTime(),
      );
  }, [data?.sessions, query, status]);

  const selectedSession =
    filteredSessions.find((session) => session.id === selectedId) ??
    null;
  const hasActiveFilters = Boolean(query.trim()) || status !== "active";

  function clearFilters() {
    setQuery("");
    setStatus("active");
  }

  function showSessionList() {
    setSelectedId(null);
    requestAnimationFrame(() => {
      const row = lastSelectedRow.current;
      (row?.isConnected ? row : searchRef.current)?.focus();
    });
  }

  function sessionUrl(session: CustomerSessionSummary) {
    return `${appUrl}/session/${session.share_token}`;
  }

  async function updateStatus(
    session: CustomerSessionSummary,
    nextStatus: "active" | "archived",
  ) {
    const action = `${session.id}:${nextStatus}`;
    setBusyAction(action);
    try {
      await apiFetch<CustomerSession>(`/api/sessions/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      await invalidateWorkspaceQueries();
      setArchiveTarget(null);
      pushToast({
        tone: "success",
        title: nextStatus === "archived" ? "Session archived" : "Session reopened",
        description:
          nextStatus === "archived"
            ? "The session has moved to your archived list."
            : "The session is active and ready for follow-up.",
      });
    } catch (updateError) {
      pushToast({
        tone: "error",
        title: "Couldn’t update session",
        description:
          updateError instanceof Error ? updateError.message : "Please try again.",
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function duplicateSession(session: CustomerSessionSummary) {
    const action = `${session.id}:duplicate`;
    setBusyAction(action);
    try {
      const result = await apiFetch<{ session: CustomerSession; url: string }>(
        `/api/sessions/${session.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "duplicate" }),
        },
      );
      await invalidateWorkspaceQueries();
      setSelectedId(result.session.id);
      setStatus("active");
      setQuery("");
      pushToast({
        tone: "success",
        title: "Session duplicated",
        description: "A fresh active copy is ready in your session list.",
      });
    } catch (duplicateError) {
      pushToast({
        tone: "error",
        title: "Couldn’t duplicate session",
        description:
          duplicateError instanceof Error
            ? duplicateError.message
            : "Please try again.",
      });
    } finally {
      setBusyAction(null);
    }
  }

  const loadErrorText =
    loadError instanceof Error ? loadError.message : loadError ? "Load failed" : null;
  const sessions = data?.sessions ?? [];
  const activeCount = sessions.filter((session) => session.status === "active").length;
  const createAction = (
    <Button asChild>
      <Link href="/sessions/create">
        <Plus className="size-4" aria-hidden="true" />
        New session
      </Link>
    </Button>
  );

  return (
    <section aria-labelledby="customer-sessions-heading" className="flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col overflow-hidden bg-canvas">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface-soft px-4 py-3 sm:px-6 md:py-4">
        <h2 id="customer-sessions-heading" className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
          Customer sessions
        </h2>
        {createAction}
      </header>

      {isLoading ? (
        <WorkspaceLoading />
      ) : loadErrorText && !data ? (
        <div className="min-h-0 overflow-auto p-4 sm:p-6">
          {isSessionSchemaMissing(loadErrorText) ? (
            <SessionMigrationNotice message={loadErrorText} />
          ) : (
            <ErrorState title="Couldn’t load sessions" description={loadErrorText} onRetry={() => void refetch()} />
          )}
        </div>
      ) : (
        <WorkspaceSplitView
          className="h-auto min-h-0 flex-1"
          listLabel="Customer session list"
          detailLabel={selectedSession?.title ?? "Session details"}
          listHidden={!sessions.length}
          hideDetailOnMobile={!selectedSession}
          hideListOnMobile={Boolean(selectedSession)}
          emptyDetail={sessions.length ? (
            <div className="grid gap-4">
              <h3 className="text-lg font-semibold tracking-tight text-ink">Session overview</h3>
              <div className="grid grid-cols-2 gap-2">
                <Metric icon={<UsersRound />} label="Active sessions" value={activeCount.toLocaleString()} />
                <Metric icon={<Archive />} label="Archived sessions" value={(sessions.length - activeCount).toLocaleString()} />
                <Metric icon={<Eye />} label="Sessions opened" value={sessions.filter((session) => session.last_opened_at).length.toLocaleString()} />
                <Metric icon={<Heart />} label="Sessions with shortlists" value={sessions.filter((session) => session.shortlisted_product_ids.length).length.toLocaleString()} />
              </div>
              <p className="text-sm text-muted">Select a session to review its shortlist, notes, and activity.</p>
            </div>
          ) : (
            <EmptyState
              icon={<UsersRound className="size-5" aria-hidden="true" />}
              title="No customer sessions yet"
              description="Create a session to share products discussed in the showroom and follow up on your customer’s shortlist."
            />
          )}
          list={
            <>
              <div className="sticky top-0 z-10 grid gap-2 border-b border-hairline bg-surface-soft px-4 py-3">
                <label className="relative block">
                  <span className="sr-only">Search sessions</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                  <Input
                    ref={searchRef}
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search customer, session, or SKU"
                    className="pl-9 shadow-none"
                  />
                </label>
                <OptionSelect
                  label="Session status"
                  className="min-h-11"
                  value={status}
                  onValueChange={setStatus}
                  options={statusOptions}
                />
              </div>

              <div className="grid gap-3 p-4">
                {loadErrorText && (
                  <p role="status" className="rounded-control border border-hairline bg-surface-card p-3 text-sm">
                    Showing the last loaded sessions. <button type="button" className="underline" onClick={() => void refetch()}>Retry</button>
                  </p>
                )}
                <p className="text-sm font-medium text-muted" aria-live="polite">
                  {filteredSessions.length} {filteredSessions.length === 1 ? "session" : "sessions"}
                </p>
                {filteredSessions.length ? (
                  <ul className="divide-y divide-hairline overflow-hidden rounded-panel border border-hairline bg-surface-soft">
                    {filteredSessions.map((session) => (
                      <li key={session.id}>
                        <SessionRow
                          session={session}
                          selected={session.id === selectedSession?.id}
                          onSelect={(button) => {
                            lastSelectedRow.current = button;
                            setSelectedId(selectedSession?.id === session.id ? null : session.id);
                            requestAnimationFrame(() => backRef.current?.focus());
                          }}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState
                    icon={<Search className="size-5" aria-hidden="true" />}
                    title={query.trim() ? "No matching sessions" : status === "archived" ? "No archived sessions" : "No active sessions"}
                    description={query.trim() ? "Try a different customer, session title, product, or SKU." : status === "archived" ? "Archived sessions will appear here." : "Reopen an archived session or create a new one."}
                    action={hasActiveFilters ? (
                      <Button variant="outline" onClick={clearFilters}>Clear filters</Button>
                    ) : (
                      <Button variant="outline" onClick={() => setStatus("all")}>View all sessions</Button>
                    )}
                  />
                )}
              </div>
            </>
          }
          detail={selectedSession ? (
            <div key={selectedSession.id} className="grid gap-4">
              <Button ref={backRef} variant="ghost" className="w-fit px-0 md:hidden" onClick={showSessionList}>
                <ChevronLeft className="size-4" aria-hidden="true" />
                Back to sessions
              </Button>
              <SessionDetail
                session={selectedSession}
                url={sessionUrl(selectedSession)}
                busyAction={busyAction}
                copied={copiedKey === selectedSession.id}
                onCopy={() => void copy(sessionUrl(selectedSession), selectedSession.id, "Session link copied")}
                onDuplicate={() => void duplicateSession(selectedSession)}
                onArchive={() => setArchiveTarget(selectedSession)}
                onReopen={() => void updateStatus(selectedSession, "active")}
              />
            </div>
          ) : null}
        />
      )}

      <Dialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open && !busyAction) setArchiveTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Archive this session?</DialogTitle>
            <DialogDescription>
              {archiveTarget
                ? `“${archiveTarget.title}” will move to the archived list. Its products, shortlist, notes, and activity will be preserved.`
                : "The session will move to your archived list."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-3 rounded-control border border-warning/20 bg-warning-soft px-4 py-3 text-sm leading-6 text-warning">
            <Archive className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            You can reopen the session later from the Archived filter.
          </div>
          <div className="flex flex-col-reverse gap-3 border-t border-hairline p-5 sm:flex-row sm:justify-end sm:px-6">
            <Button
              type="button"
              variant="outline"
              disabled={Boolean(busyAction)}
              onClick={() => setArchiveTarget(null)}
            >
              Keep active
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={
                archiveTarget
                  ? busyAction === `${archiveTarget.id}:archived`
                  : false
              }
              onClick={() => {
                if (archiveTarget) void updateStatus(archiveTarget, "archived");
              }}
            >
              <Archive className="size-4" aria-hidden="true" />
              Archive session
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function SessionRow({
  session,
  selected,
  onSelect,
}: {
  session: CustomerSessionSummary;
  selected: boolean;
  onSelect: (button: HTMLButtonElement) => void;
}) {
  const image = getPrimaryImage(session.products);

  return (
    <button
      type="button"
      aria-current={selected ? "true" : undefined}
      onClick={(event) => onSelect(event.currentTarget)}
      className={cn(
        "grid w-full grid-cols-[56px_minmax(0,1fr)] items-center gap-3 p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring",
        selected ? "bg-accent-soft/60" : "hover:bg-surface-card",
      )}
    >
      {image ? (
        <img
          src={image.public_url}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-14 rounded-control border border-hairline bg-surface-card object-cover"
        />
      ) : (
        <span className="grid size-14 place-items-center rounded-control border border-hairline bg-surface-card text-muted">
          <UsersRound className="size-5" aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0">
        <span className="block break-words text-sm font-semibold leading-snug text-ink">{session.title}</span>
        <span className="mt-1 block truncate text-sm text-muted">
          {session.customer_name ? `${session.customer_name} · ` : ""}{formatDate(session.updated_at)}
        </span>
        <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          {session.status === "archived" && <Badge variant="outline">Archived</Badge>}
          <span>{session.shortlisted_product_ids.length} shortlisted</span>
        </span>
      </span>
    </button>
  );
}

function SessionDetail({
  session,
  url,
  busyAction,
  copied,
  onCopy,
  onDuplicate,
  onArchive,
  onReopen,
}: {
  session: CustomerSessionSummary;
  url: string;
  busyAction: string | null;
  copied: boolean;
  onCopy: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onReopen: () => void;
}) {
  const whatsAppText = encodeURIComponent(
    `Here is your Vizora showroom session: ${url}`,
  );
  const shortlistedIds = new Set(session.shortlisted_product_ids);
  const discussedIds = new Set(session.discussed_product_ids);
  const shortlisted = session.products.filter((product) =>
    shortlistedIds.has(product.id),
  );
  const otherProducts = session.products.filter((product) => !shortlistedIds.has(product.id));
  const notes = getSessionNotes(session);
  const activity = [...session.events]
    .sort(
      (first, second) =>
        new Date(second.created_at).getTime() -
        new Date(first.created_at).getTime(),
    )
    .slice(0, 8);
  const isBusy = Boolean(busyAction?.startsWith(`${session.id}:`));

  return (
    <article className="grid gap-6">
      <header className="grid gap-4 border-b border-hairline pb-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {session.status === "archived" && <Badge variant="outline">Archived</Badge>}
            <h2 className="mt-2 break-words text-2xl font-semibold leading-tight tracking-tight text-ink sm:text-3xl">{session.title}</h2>
            {session.customer_name && <p className="mt-1 text-sm text-body">{session.customer_name}</p>}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="More session actions" className="shrink-0" loading={isBusy}>
                <MoreHorizontal className="size-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <a href={`https://wa.me/?text=${whatsAppText}`} target="_blank" rel="noreferrer">
                  <MessageCircle aria-hidden="true" /> Share via WhatsApp
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onDuplicate}>
                <CopyPlus aria-hidden="true" /> Duplicate session
              </DropdownMenuItem>
              {session.status === "active" ? (
                <DropdownMenuItem onSelect={onArchive}>
                  <Archive aria-hidden="true" /> Archive session
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={onReopen}>
                  <RotateCcw aria-hidden="true" /> Reopen session
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={onCopy}>
            {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            {copied ? "Copied" : "Copy customer link"}
          </Button>
          <Button variant="outline" asChild>
            <a href={url} target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" aria-hidden="true" />
              Open session
            </a>
          </Button>
        </div>

        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted">Created</dt>
            <dd className="mt-0.5 text-ink">{formatDate(session.created_at)}</dd>
          </div>
          <div>
            <dt className="text-muted">Updated</dt>
            <dd className="mt-0.5 text-ink">{formatDate(session.updated_at)}</dd>
          </div>
          <div>
            <dt className="text-muted">Last opened</dt>
            <dd className="mt-0.5 text-ink">{session.last_opened_at ? formatDate(session.last_opened_at) : "Not opened yet"}</dd>
          </div>
        </dl>
      </header>

      <section aria-labelledby="session-activity-heading" className="grid gap-3">
        <h3 id="session-activity-heading" className="text-sm font-semibold text-ink">
          Activity
        </h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Metric icon={<Eye />} label="Opens" value={String(session.open_count)} />
          <Metric
            icon={<RotateCcw />}
            label="Revisits"
            value={String(session.revisit_count)}
          />
          <Metric
            icon={<MessageSquareText />}
            label="Discussed"
            value={String(session.discussed_product_ids.length)}
          />
          <Metric
            icon={<NotebookPen />}
            label="Notes"
            value={String(session.note_count)}
          />
        </div>
      </section>

      <section aria-labelledby="session-shortlist-heading" className="grid gap-3">
        <h3 id="session-shortlist-heading" className="text-sm font-semibold text-ink">
          Shortlist · {shortlisted.length}
        </h3>
        {shortlisted.length ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {shortlisted.map((product) => (
              <ProductSummary key={product.id} product={product} discussed={discussedIds.has(product.id)} />
            ))}
          </div>
        ) : (
          <div className="rounded-control border border-dashed border-hairline-strong bg-surface-soft p-5 text-sm leading-6 text-muted">
            The customer has not shortlisted a product yet.
          </div>
        )}
      </section>

      {otherProducts.length > 0 && (
        <section aria-labelledby="session-products-heading" className="grid gap-3">
          <h3 id="session-products-heading" className="text-sm font-semibold text-ink">
            {shortlisted.length ? "Other shared products" : "Shared products"} · {otherProducts.length}
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {otherProducts.map((product) => (
              <ProductSummary key={product.id} product={product} discussed={discussedIds.has(product.id)} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="session-notes-heading" className="grid gap-3">
        <h3 id="session-notes-heading" className="text-sm font-semibold text-ink">
          Customer notes · {notes.length}
        </h3>
        {notes.length ? (
          <div className="grid gap-3">
            {notes.map((note) => (
              <blockquote
                key={note.event.id}
                className="rounded-control border border-hairline bg-surface-soft p-4"
              >
                <p className="text-sm leading-6 text-body">“{note.text}”</p>
                <footer className="mt-2 text-xs text-muted">
                  {note.productName ?? "Session"} · {formatDateTime(note.event.created_at)}
                </footer>
              </blockquote>
            ))}
          </div>
        ) : (
          <div className="rounded-control border border-dashed border-hairline-strong bg-surface-soft p-5 text-sm leading-6 text-muted">
            Notes added by the customer will appear here.
          </div>
        )}
      </section>

      <section aria-labelledby="session-timeline-heading" className="grid gap-3">
        <h3 id="session-timeline-heading" className="text-sm font-semibold text-ink">
          Recent activity
        </h3>
        {activity.length ? (
          <ol className="grid gap-0 overflow-hidden rounded-panel border border-hairline bg-surface-soft">
            {activity.map((event) => {
              const product = session.products.find(
                (item) => item.id === event.product_id,
              );
              return (
                <li
                  key={event.id}
                  className="flex items-start gap-3 border-b border-hairline p-3.5 last:border-b-0"
                >
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-control bg-surface-card text-muted">
                    <Clock3 className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">
                      {activityLabels[event.event_type]}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {product?.name ?? "Customer session"}
                    </p>
                  </div>
                  <time className="shrink-0 text-xs text-muted" dateTime={event.created_at}>
                    {formatDateTime(event.created_at)}
                  </time>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="rounded-control border border-dashed border-hairline-strong bg-surface-soft p-5 text-sm leading-6 text-muted">
            Customer activity will appear after the session is opened.
          </div>
        )}
      </section>
    </article>
  );
}

function ProductSummary({
  product,
  discussed,
}: {
  product: ProductWithImages;
  discussed: boolean;
}) {
  const image = getPrimaryImage([product]);

  return (
    <div className="flex items-center gap-3 rounded-control border border-hairline bg-surface-soft p-3">
      {image ? (
        <img
          src={image.public_url}
          alt=""
          className="size-12 shrink-0 rounded-control border border-hairline bg-surface-card object-cover"
        />
      ) : (
        <span className="grid size-12 shrink-0 place-items-center rounded-control border border-hairline bg-surface-card text-muted">
          <Package className="size-5" aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">{product.name}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>{product.sku}</span>
          {discussed ? (
            <span className="inline-flex items-center gap-1 text-accent">
              <Heart className="size-3" aria-hidden="true" />
              Discussed
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Metric({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-control border border-hairline bg-surface-soft p-3">
      <div className="flex items-center gap-2 text-muted [&>svg]:size-4">
        {icon}
        <span className="text-sm font-medium">{label}</span>
      </div>
      <p className="mt-2 text-lg font-semibold tabular-nums text-ink">{value}</p>
    </div>
  );
}

function getPrimaryImage(products: ProductWithImages[]) {
  for (const product of products) {
    const image =
      product.images.find((item) => item.is_primary) ?? product.images[0];
    if (image) return image;
  }
  return null;
}

function getSessionNotes(session: CustomerSessionSummary) {
  return session.events
    .filter((event) => event.event_type === "note_added")
    .flatMap((event) => {
      const text = getEventNote(event);
      if (!text) return [];
      const product = session.products.find((item) => item.id === event.product_id);
      return [{ event, text, productName: product?.name }];
    })
    .sort(
      (first, second) =>
        new Date(second.event.created_at).getTime() -
        new Date(first.event.created_at).getTime(),
    );
}

function getEventNote(event: SessionEvent) {
  if (!event.metadata || typeof event.metadata !== "object" || Array.isArray(event.metadata)) {
    return null;
  }
  const note = (event.metadata as Record<string, unknown>).note;
  return typeof note === "string" && note.trim() ? note.trim() : null;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}
