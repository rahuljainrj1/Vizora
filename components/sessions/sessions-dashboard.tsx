"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import {
  Archive,
  ChevronLeft,
  Check,
  Copy,
  CopyPlus,
  ExternalLink,
  Eye,
  Heart,
  MessageCircle,
  MoreHorizontal,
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
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SessionActivity } from "@/components/sessions/session-activity";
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
import { SelectionSummary } from "@/components/sessions/selection-summary";
import { SessionEstimates } from "@/components/sessions/session-estimates";
import { apiFetch, workspaceFetch } from "@/lib/client-api";
import { useQueueSessionStatus } from "@/components/app/session-sync";
import { useInvalidateWorkspaceQueries, useSessionsQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type {
  CustomerSession,
  CustomerSessionSummary,
  ProductWithImages,
} from "@/lib/types";

const statusOptions = [
  { value: "active", label: "Active" },
  { value: "archived", label: "Archived" },
  { value: "all", label: "All sessions" },
];

export function SessionsDashboard({ appUrl, initialStatus = "active", initialSessionId }: {
  appUrl: string;
  initialStatus?: "active" | "all";
  initialSessionId?: string;
}) {
  const {
    data = null,
    error: loadError,
    isLoading,
    isPaused,
    refetch,
  } = useSessionsQuery();
  const invalidateWorkspaceQueries = useInvalidateWorkspaceQueries();
  const queueSessionStatus = useQueueSessionStatus();
  const { pushToast } = useToast();
  const { copy, copiedKey } = useCopyToClipboard();
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const lastSelectedRow = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState<string>(initialStatus);
  const [selectedId, setSelectedId] = useState<string | null>(initialSessionId ?? null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<CustomerSessionSummary | null>(null);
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
      const result = await queueSessionStatus(session, nextStatus);
      setArchiveTarget(null);
      pushToast({
        tone: "success",
        title: result === "queued" ? "Session update queued"
          : nextStatus === "archived" ? "Session archived" : "Session reopened",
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

  async function changePublicAccess(session: CustomerSessionSummary, action: "publish" | "unpublish" | "revoke") {
    setBusyAction(`${session.id}:${action}`);
    try {
      const updated = await workspaceFetch<CustomerSession>(session.vendor_id, `/api/sessions/${session.id}/public-access`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, expectedAccess: session.public_access, expectedToken: session.share_token }),
      });
      setRevokeTarget(null);
      await refetch();
      pushToast({ tone: "success", title: `Customer link ${updated.public_access}` });
    } catch (error) {
      await refetch();
      pushToast({
        tone: "error", title: "Couldn’t update the customer link",
        description: error instanceof Error ? error.message : "Please try again.",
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
    <Button variant={selectedSession ? "outline" : "default"} asChild>
      <Link href="/sessions/create">
        <Plus className="size-4" aria-hidden="true" />
        New session
      </Link>
    </Button>
  );

  return (
    <section aria-labelledby="customer-sessions-heading" className="flex h-[calc(100dvh-3.75rem)] min-h-0 flex-col overflow-hidden bg-canvas">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-hairline bg-canvas px-4 py-4 sm:px-6 md:py-5">
        <div>
          <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">Sales workspace</p>
          <h2 id="customer-sessions-heading" className="text-xl font-semibold tracking-tight text-ink sm:text-[26px]">
            Customer sessions
          </h2>
        </div>
        {createAction}
      </header>

      {isPaused && !data ? (
        <p className="p-4 text-sm text-muted">No customer sessions have been cached for offline use.</p>
      ) : isLoading ? (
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
          insetDetail={!selectedSession}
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
            <SessionDetail
              key={selectedSession.id}
              session={selectedSession}
              url={sessionUrl(selectedSession)}
              busyAction={busyAction}
              copied={copiedKey === selectedSession.id}
              backAction={(
                <Button ref={backRef} variant="ghost" className="mx-3 mt-2 w-fit px-0 sm:mx-5 md:hidden" onClick={showSessionList}>
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Back to sessions
                </Button>
              )}
              onCopy={() => void copy(sessionUrl(selectedSession), selectedSession.id, "Session link copied")}
              onPublish={() => void changePublicAccess(selectedSession, "publish")}
              onUnpublish={() => void changePublicAccess(selectedSession, "unpublish")}
              onRevoke={() => setRevokeTarget(selectedSession)}
              onDuplicate={() => void duplicateSession(selectedSession)}
              onArchive={() => setArchiveTarget(selectedSession)}
              onReopen={() => void updateStatus(selectedSession, "active")}
            />
          ) : null}
        />
      )}

      <Dialog open={Boolean(revokeTarget)} onOpenChange={(open) => { if (!open && !busyAction) setRevokeTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke customer link?</DialogTitle>
            <DialogDescription>
              This link will stop working permanently. Staff can still access the session and publish a new link.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={Boolean(busyAction)} onClick={() => setRevokeTarget(null)}>Cancel</Button>
            <Button variant="danger" loading={Boolean(busyAction)} onClick={() => {
              if (revokeTarget) void changePublicAccess(revokeTarget, "revoke");
            }}>Revoke link</Button>
          </div>
        </DialogContent>
      </Dialog>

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
        {(session.assigned_salesperson || session.customer_email || session.customer_phone) && <span className="mt-1 block truncate text-xs text-muted">
          {[session.assigned_salesperson, session.customer_email, session.customer_phone].filter(Boolean).join(" · ")}
        </span>}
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
  backAction,
  onCopy,
  onPublish,
  onUnpublish,
  onRevoke,
  onDuplicate,
  onArchive,
  onReopen,
}: {
  session: CustomerSessionSummary;
  url: string;
  busyAction: string | null;
  copied: boolean;
  backAction: React.ReactNode;
  onCopy: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
  onRevoke: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onReopen: () => void;
}) {
  const whatsAppText = encodeURIComponent(
    `Here is your Vizora showroom session: ${url}`,
  );
  const isBusy = Boolean(busyAction?.startsWith(`${session.id}:`));

  return (
    <article>
      <Tabs defaultValue="overview" activationMode="manual" className="@container min-w-0">
        <div className="sticky top-0 z-10 bg-canvas">
          {backAction}
          <header className="flex items-start justify-between gap-3 px-3 pt-3 sm:px-5 sm:pt-5 xl:px-6 xl:pt-6">
            <div className="min-w-0">
              <Badge variant={session.status === "active" ? "accent" : "outline"} className="capitalize">{session.status}</Badge>
              <Badge variant="outline" className="ml-1">Link {session.public_access}</Badge>
              <div className="mt-1 flex items-center gap-1">
                <h2 className="min-w-0 break-words text-2xl font-semibold leading-tight tracking-tight text-ink sm:text-3xl">{session.title}</h2>
                {session.public_access === "published" && <Button variant="ghost" size="icon" className="shrink-0 border-transparent bg-transparent" asChild>
                  <a href={url} target="_blank" rel="noreferrer" aria-label="Open session" title="Open session">
                    <ExternalLink className="size-4" aria-hidden="true" />
                  </a>
                </Button>}
              </div>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="More session actions" className="shrink-0" loading={isBusy}>
                  <MoreHorizontal className="size-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {session.public_access === "published" ? (
                  <>
                    <DropdownMenuItem onSelect={onCopy}>
                      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                      {copied ? "Copied" : "Copy customer link"}
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <a href={`https://wa.me/?text=${whatsAppText}`} target="_blank" rel="noreferrer">
                        <MessageCircle aria-hidden="true" /> Share via WhatsApp
                      </a>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={onUnpublish}>Unpublish link</DropdownMenuItem>
                  </>
                ) : (
                  <DropdownMenuItem onSelect={onPublish}>
                    {session.public_access === "revoked" ? "Publish new link" : "Publish link"}
                  </DropdownMenuItem>
                )}
                {session.public_access !== "revoked" && <DropdownMenuItem onSelect={onRevoke}>Revoke link</DropdownMenuItem>}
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
          </header>
          <TabsList aria-label="Session details" className="px-3 sm:px-5 xl:px-6">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="customer">Customer</TabsTrigger>
            <TabsTrigger value="activity">Recent Activity</TabsTrigger>
            <TabsTrigger value="estimates">Estimates</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="p-3 sm:p-5 xl:p-6">
          <dl className="grid grid-cols-2 gap-2 @lg:grid-cols-3 @3xl:grid-cols-6">
            {[
              ["Products", session.products.length],
              ["Shortlisted", session.shortlisted_product_ids.length],
              ["Discussed", session.discussed_product_ids.length],
              ["Notes", session.note_count],
              ["Opens", session.open_count],
              ["Revisits", session.revisit_count],
            ].map(([label, count]) => (
              <div key={label} className="rounded-control border border-hairline bg-surface-soft p-3">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums text-ink">{count}</dd>
              </div>
            ))}
          </dl>
        </TabsContent>

        <TabsContent value="customer" className="p-3 sm:p-5 xl:p-6">
          <Card className="p-4">
            <h3 className="text-sm font-semibold text-ink">Customer details</h3>
            {session.customer_name || session.customer_email || session.customer_phone || session.assigned_salesperson ? (
              <dl className="mt-3 grid gap-x-5 gap-y-3 text-sm sm:grid-cols-2">
                {[
                  ["Name", session.customer_name],
                  ["Email", session.customer_email],
                  ["Phone", session.customer_phone],
                  ["Assigned salesperson", session.assigned_salesperson],
                  ["Project / room", session.title],
                ].filter(([, value]) => value).map(([label, value]) => <div key={label} className="min-w-0">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="mt-0.5 break-words text-ink">{value}</dd>
                </div>)}
              </dl>
            ) : (
              <p className="mt-2 text-sm text-muted">No customer information has been added to this session.</p>
            )}
          </Card>
          <div className="mt-5">
            <SelectionSummary sessionId={session.id} vendorId={session.vendor_id} products={session.products} />
          </div>
        </TabsContent>

        <TabsContent value="activity" className="p-3 sm:p-5 xl:p-6">
          <SessionActivity session={session} />
        </TabsContent>

        <TabsContent value="estimates" className="p-3 sm:p-5 xl:p-6">
          <SessionEstimates sessionId={session.id} vendorId={session.vendor_id} />
        </TabsContent>
      </Tabs>
    </article>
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

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}
