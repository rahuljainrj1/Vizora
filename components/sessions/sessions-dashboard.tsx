"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import {
  Archive,
  Check,
  Clock3,
  Copy,
  CopyPlus,
  ExternalLink,
  Eye,
  Heart,
  MessageCircle,
  MessageSquareText,
  NotebookPen,
  Package,
  Plus,
  RotateCcw,
  Search,
  UsersRound,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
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
  { value: "active", label: "Active sessions" },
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

  function selectSession(sessionId: string) {
    setSelectedId(current => current === sessionId ? null : sessionId);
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

  if (isLoading) return <WorkspaceLoading />;

  const loadErrorText =
    loadError instanceof Error ? loadError.message : loadError ? "Load failed" : null;

  if (loadErrorText && !data) {
    if (isSessionSchemaMissing(loadErrorText)) {
      return <SessionMigrationNotice message={loadErrorText} />;
    }
    return (
      <ErrorState
        title="Couldn’t load sessions"
        description={loadErrorText}
        onRetry={() => void refetch()}
      />
    );
  }

  const emptyDetail = (
    <EmptyState
      icon={<UsersRound className="size-5" aria-hidden="true" />}
      title={
        filteredSessions.length
          ? "Select a session"
          : data?.sessions.length
            ? "No sessions in this view"
            : "No sessions yet"
      }
      description={
        filteredSessions.length
          ? "Choose a customer session to review the shortlist, notes, and activity."
          : data?.sessions.length
            ? "Try another search or status filter."
            : "Create a session from the products discussed with your customer."
      }
      action={
        hasActiveFilters ? (
          <Button variant="outline" onClick={clearFilters}>
            Clear filters
          </Button>
        ) : (
          <Button asChild>
            <Link href="/sessions/create">
              <Plus className="size-4" aria-hidden="true" />
              Create session
            </Link>
          </Button>
        )
      }
    />
  );

  return (
    <div className="grid gap-4">
      <WorkspaceSplitView
        listLabel="Customer session list"
        detailLabel={selectedSession?.title ?? "Session details"}
        listHidden={!data?.sessions?.length}
        emptyDetail={
          data?.sessions?.length ? (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Customer sessions overview</h2>
              <dl className="rounded-control border border-hairline bg-surface-soft p-4">
                <dt className="text-sm text-muted">Customer sessions</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums">{data?.sessions.length ?? 0}</dd>
              </dl>
              {emptyDetail}
            </div>
          ) : emptyDetail
        }
        list={
          <div className="min-h-full">
            <div className="sticky top-0 z-10 space-y-3 border-b border-hairline bg-surface-soft/95 p-4 backdrop-blur-md">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-ink">
                  {filteredSessions.length}{" "}
                  {filteredSessions.length === 1 ? "session" : "sessions"}
                </p>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-xs font-semibold text-body hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    Clear
                  </button>
                ) : null}
              </div>
              <label className="relative block">
                <span className="sr-only">Search sessions</span>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search customer, project, or SKU"
                  className="pl-10"
                />
              </label>
              <label>
                <span className="sr-only">Filter by session status</span>
                <Select
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                >
                  {statusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </label>
            </div>

            {filteredSessions.length ? (
              <div className="divide-y divide-hairline">
                {filteredSessions.map((session) => (
                  <SessionRow
                    key={session.id}
                    session={session}
                    selected={session.id === selectedSession?.id}
                    onSelect={() => selectSession(session.id)}
                  />
                ))}
              </div>
            ) : (
              <div className="p-4">
                <EmptyState
                  icon={<UsersRound className="size-5" aria-hidden="true" />}
                  title={
                    data?.sessions.length
                      ? "No matching sessions"
                      : "Create your first session"
                  }
                  description={
                    data?.sessions.length
                      ? "Clear the filters to return to your session list."
                      : "Package a product selection and share it while the customer is present."
                  }
                  action={
                    hasActiveFilters ? (
                      <Button variant="outline" onClick={clearFilters}>
                        Clear filters
                      </Button>
                    ) : (
                      <Button asChild>
                        <Link href="/sessions/create">
                          <Plus className="size-4" aria-hidden="true" />
                          Create session
                        </Link>
                      </Button>
                    )
                  }
                />
              </div>
            )}
          </div>
        }
        detail={
          selectedSession ? (
            <SessionDetail
              session={selectedSession}
              appUrl={appUrl}
              busyAction={busyAction}
              copied={copiedKey === selectedSession.id}
              onCopy={() =>
                void copy(
                  sessionUrl(selectedSession),
                  selectedSession.id,
                  "Session link copied",
                )
              }
              onDuplicate={() => void duplicateSession(selectedSession)}
              onArchive={() => setArchiveTarget(selectedSession)}
              onReopen={() => void updateStatus(selectedSession, "active")}
            />
          ) : null
        }
      />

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
    </div>
  );
}

function SessionRow({
  session,
  selected,
  onSelect,
}: {
  session: CustomerSessionSummary;
  selected: boolean;
  onSelect: () => void;
}) {
  const image = getPrimaryImage(session.products);

  return (
    <button
      type="button"
      aria-current={selected ? "true" : undefined}
      onClick={onSelect}
      className={cn(
        "grid w-full grid-cols-[56px_minmax(0,1fr)] items-center gap-3 p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring",
        selected ? "bg-accent-soft/60" : "hover:bg-surface-card",
      )}
    >
      {image ? (
        <img
          src={image.public_url}
          alt=""
          className="size-14 rounded-control border border-hairline bg-surface-card object-cover"
        />
      ) : (
        <span className="grid size-14 place-items-center rounded-control border border-hairline bg-surface-card text-muted">
          <UsersRound className="size-5" aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge variant={session.status === "active" ? "accent" : "outline"}>
            {session.status}
          </Badge>
          {session.shortlisted_product_ids.length ? (
            <Badge variant="outline">
              {session.shortlisted_product_ids.length} shortlisted
            </Badge>
          ) : null}
        </span>
        <span className="mt-2 block truncate text-sm font-semibold text-ink">
          {session.title}
        </span>
        <span className="mt-1 block truncate text-xs leading-5 text-muted">
          {session.customer_name || "No customer name"} ·{" "}
          {formatDate(session.updated_at)}
        </span>
      </span>
    </button>
  );
}

function SessionDetail({
  session,
  appUrl,
  busyAction,
  copied,
  onCopy,
  onDuplicate,
  onArchive,
  onReopen,
}: {
  session: CustomerSessionSummary;
  appUrl: string;
  busyAction: string | null;
  copied: boolean;
  onCopy: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onReopen: () => void;
}) {
  const url = `${appUrl}/session/${session.share_token}`;
  const whatsAppText = encodeURIComponent(
    `Here is your Vizora showroom session: ${url}`,
  );
  const shortlistedIds = new Set(session.shortlisted_product_ids);
  const discussedIds = new Set(session.discussed_product_ids);
  const shortlisted = session.products.filter((product) =>
    shortlistedIds.has(product.id),
  );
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
      <SessionCover session={session} />

      <header className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={session.status === "active" ? "accent" : "outline"}>
            {session.status}
          </Badge>
          <Badge variant="outline">
            {session.products.length}{" "}
            {session.products.length === 1 ? "product" : "products"}
          </Badge>
        </div>
        <div>
          <h2 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
            {session.title}
          </h2>
          <p className="mt-2 text-sm text-body">
            {session.customer_name || "No customer name added"}
          </p>
        </div>
        <dl className="grid gap-2 text-xs text-muted sm:grid-cols-2">
          <div>
            <dt className="inline">Created: </dt>
            <dd className="inline">{formatDate(session.created_at)}</dd>
          </div>
          <div>
            <dt className="inline">Updated: </dt>
            <dd className="inline">{formatDate(session.updated_at)}</dd>
          </div>
          <div>
            <dt className="inline">Last opened: </dt>
            <dd className="inline">
              {session.last_opened_at
                ? formatDate(session.last_opened_at)
                : "Not opened yet"}
            </dd>
          </div>
        </dl>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button variant="outline" asChild>
            <a href={url} target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" aria-hidden="true" />
              Open
            </a>
          </Button>
          <Button variant="outline" asChild>
            <a
              href={`https://wa.me/?text=${whatsAppText}`}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              WhatsApp
            </a>
          </Button>
          <Button variant="outline" onClick={onCopy}>
            {copied ? (
              <Check className="size-4" aria-hidden="true" />
            ) : (
              <Copy className="size-4" aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy link"}
          </Button>
          <Button
            variant="outline"
            loading={busyAction === `${session.id}:duplicate`}
            disabled={isBusy}
            onClick={onDuplicate}
          >
            <CopyPlus className="size-4" aria-hidden="true" />
            Duplicate
          </Button>
          {session.status === "active" ? (
            <Button variant="danger" disabled={isBusy} onClick={onArchive}>
              <Archive className="size-4" aria-hidden="true" />
              Archive
            </Button>
          ) : (
            <Button
              loading={busyAction === `${session.id}:active`}
              disabled={isBusy}
              onClick={onReopen}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Reopen
            </Button>
          )}
        </div>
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

function SessionCover({ session }: { session: CustomerSessionSummary }) {
  const images = session.products
    .flatMap((product) =>
      product.images.map((image) => ({ ...image, productName: product.name })),
    )
    .slice(0, 3);

  return (
    <div className="grid aspect-[16/9] grid-cols-3 gap-px overflow-hidden rounded-panel border border-hairline bg-hairline">
      {[0, 1, 2].map((index) => {
        const image = images[index];
        return image ? (
          <img
            key={image.id}
            src={image.public_url}
            alt={image.alt_text ?? image.productName}
            className="h-full w-full bg-surface-card object-cover"
          />
        ) : (
          <div
            key={index}
            className="grid place-items-center bg-surface-card text-muted"
          >
            <UsersRound className="size-6" aria-hidden="true" />
          </div>
        );
      })}
    </div>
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
        <span className="text-xs font-medium">{label}</span>
      </div>
      <p className="mt-2 text-lg font-semibold text-ink">{value}</p>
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
