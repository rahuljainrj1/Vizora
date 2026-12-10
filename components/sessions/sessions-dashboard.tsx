"use client";

import { Table, TableCell } from "@/components/ui/table";
import Link from "next/link";
import {
  ArrowLeft,
  Archive,
  Check,
  Copy,
  CopyPlus,
  MessageCircle,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Users,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useCopyToClipboard, useToast } from "@/components/app/toast";
import {
  EmptyState,
  ErrorState,
  WorkspaceLoading,
} from "@/components/app/workspace-feedback";
import {
  isSessionSchemaMissing,
  SessionMigrationNotice,
} from "@/components/sessions/session-migration-notice";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SessionActivity } from "@/components/sessions/session-activity";
import { Button, buttonVariants, FilterPill } from "@/components/ui/button";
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
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { SelectionSummary } from "@/components/sessions/selection-summary";
import { SessionEstimates } from "@/components/sessions/session-estimates";
import { apiFetch, workspaceFetch } from "@/lib/client-api";
import { useQueueSessionStatus } from "@/components/app/session-sync";
import { useInvalidateWorkspaceQueries, useSessionsQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type {
  CustomerSession,
  CustomerSessionSummary,
} from "@/lib/types";

const btnAccent = buttonVariants({ variant: "warm", size: "compact" });
const btnSecondary = buttonVariants({ variant: "outline", size: "compact" });
const fieldPill = "vizora-control min-h-(--vizora-compact-size) rounded-(--vizora-radius-chip) border border-[var(--border-input)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--ink-primary)] outline-none placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-tan)]";
const chip = "inline-flex items-center rounded-3xl px-[9px] py-0.5 text-[11px] font-semibold whitespace-nowrap";
const sectionLabel = "vizora-section-label";
const card = "vizora-panel";
const gutter = "vizora-page-gutter";
const cell = "border-b border-[var(--border-rule)] px-3.5 py-[11px] align-middle text-[13px] text-[var(--ink-dashboard)]";

const tone = {
  won: "bg-[var(--status-won-bg)] text-[var(--status-won-ink)]",
  neutral: "bg-[var(--status-neutral-bg)] text-[var(--status-neutral-ink)]",
} as const;

const availability: Record<string, { label: string; className: string }> = {
  active: { label: "Active", className: tone.won },
  archived: { label: "Archived", className: tone.neutral },
};

const statusOptions = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "archived", label: "Archived" },
];

function EmptySessions() {
  return <section aria-labelledby="sessions-empty-title" className="grid min-h-80 place-content-center px-4 py-10 text-center">
    <div className="mx-auto mb-4 grid size-12 place-items-center rounded-xl border border-[var(--border-card)] bg-[var(--bg-avatar)] text-[var(--ink-secondary)]"><Users aria-hidden="true" size={22} /></div>
    <h2 id="sessions-empty-title" className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">No sessions yet</h2>
    <p className="mt-1.5 text-[12.5px] text-[var(--ink-secondary)]">Create a session to share a product selection with a customer.</p>
    <div className="mt-5 flex justify-center">
      <Link href="/sessions/create" className={btnAccent}><Plus aria-hidden="true" /> New Session</Link>
    </div>
  </section>;
}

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
  const opener = useRef<HTMLElement | null>(null);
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

  function openSession(id: string) {
    if (document.activeElement instanceof HTMLElement) opener.current = document.activeElement;
    setSelectedId(id);
  }
  function closeDetails() {
    setSelectedId(null);
  }
  function clearFilters() {
    setQuery("");
    setStatus(initialStatus);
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

  return (
    <section aria-labelledby="customer-sessions-heading"
      className="flex vizora-workspace-height min-h-0 flex-col overflow-hidden bg-[var(--bg-page)] text-[13px] leading-[1.45] text-[var(--ink-dashboard)]">
      <header className={cn("flex shrink-0 flex-wrap items-end justify-between gap-4 py-5", gutter)}>
        <div>
          <h2 id="customer-sessions-heading" className="text-xl leading-[1.25] font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            Sessions
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[var(--ink-secondary)]">Active showroom consultations, product selections, and quote handoffs.</p>
        </div>
        <Link href="/sessions/create" className={btnAccent}><Plus aria-hidden="true" /> New Session</Link>
      </header>

      {isPaused && !data ? (
        <p className={cn("text-[13px] text-[var(--ink-secondary)]", gutter)}>No customer sessions have been cached for offline use.</p>
      ) : isLoading ? (
        <WorkspaceLoading />
      ) : loadErrorText && !data ? (
        <div className={cn("min-h-0 overflow-auto py-4", gutter)}>
          {isSessionSchemaMissing(loadErrorText) ? (
            <SessionMigrationNotice message={loadErrorText} />
          ) : (
            <ErrorState title="Couldn’t load sessions" description={loadErrorText} onRetry={() => void refetch()} />
          )}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {!sessions.length ? <EmptySessions /> : <div className="@container min-w-0 vizora-page-gutter pb-9">
            <section aria-label="Customer session list" className="overflow-hidden vizora-panel">
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-rule)] px-4 py-2.5">
                <div role="group" aria-label="Session status" className="flex flex-wrap items-center gap-1.5">
                  {statusOptions.map((option) => (
                    <FilterPill key={option.value} active={status === option.value} onClick={() => setStatus(option.value)}>{option.label}</FilterPill>
                  ))}
                </div>
                <input ref={searchRef} type="text" aria-label="Filter sessions" maxLength={120} value={query} placeholder="Filter sessions..."
                  onChange={(event) => setQuery(event.target.value)} className={cn(fieldPill, "min-w-0 w-full sm:w-[190px]")} />
              </div>
              <p className="sr-only" aria-live="polite">{filteredSessions.length} {filteredSessions.length === 1 ? "session" : "sessions"}</p>

              {filteredSessions.length === 0 ? <div className="p-4">
                <EmptyState compact title="No matching sessions">
                  <p>Change your search or filters to see more results.</p>
                  <button type="button" className={cn(btnSecondary, "mt-4")} onClick={clearFilters}>Clear filters</button>
                </EmptyState>
              </div> : <Table stackOnTouch aria-label="Customer sessions" className="w-full desktop:min-w-[820px] border-collapse text-left">
                  <thead role="rowgroup">
                    <tr role="row">{["Session / Project", "Customer", "Salesperson", "Selections", "Estimate", "Status", "Updated"].map((heading) =>
                      <th role="columnheader" key={heading} scope="col" className="border-b border-[var(--border-rule)] bg-[var(--bg-chip)] px-3.5 py-[9px] text-[11px] font-semibold whitespace-nowrap text-[var(--ink-muted)] select-none">{heading}</th>)}
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {filteredSessions.map((session) => {
                      const active = selectedId === session.id;
                      const state = availability[session.status] ?? availability.archived;
                      return <tr role="row" key={session.id}
                        onClick={(event) => { if (!(event.target as HTMLElement).closest("button,a")) openSession(session.id); }}
                        className={cn("cursor-pointer transition-colors duration-[120ms] motion-reduce:transition-none hover:bg-[var(--bg-row-selected)] [&:last-child>td]:border-b-0 [&:last-child>th]:border-b-0",
                          active && "bg-[var(--bg-row-selected)]")}>
                        <th role="rowheader" scope="row" className={cn(cell, "font-normal")}>
                          <button type="button" aria-expanded={active} onClick={() => openSession(session.id)}
                            className="block text-left font-semibold break-words text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-focus-ring">{session.title}</button>
                          <span className="block text-[11.5px] text-[var(--ink-muted)]">{session.id.slice(0, 8)}</span>
                        </th>
                        <TableCell label="Customer" className={cell}>{session.customer_name || "—"}</TableCell>
                        <TableCell label="Salesperson" className={cell}>{session.assigned_salesperson || "—"}</TableCell>
                        <TableCell label="Selections" className={cn(cell, "tabular-nums")}>{session.products.length} {session.products.length === 1 ? "item" : "items"}</TableCell>
                        <TableCell label="Estimate" className={cn(cell, "text-[var(--ink-muted)]")}>—</TableCell>
                        <TableCell label="Status" className={cell}><span className={cn(chip, state.className)}>{state.label}</span></TableCell>
                        <TableCell label="Updated" className={cn(cell, "whitespace-nowrap text-[var(--ink-secondary)]")}>{formatDate(session.updated_at)}</TableCell>
                      </tr>;
                    })}
                  </tbody>
                </Table>}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-rule)] px-4 py-2.5 text-xs text-[var(--ink-muted)]">
                <span>Showing {filteredSessions.length} of {sessions.length} sessions</span>
                <span>Sorted by last activity</span>
              </div>
            </section>
          </div>}
        </div>
      )}

      <Sheet open={Boolean(selectedSession)} onOpenChange={(open) => { if (!open) closeDetails(); }}>
        {/* The Sheet is portaled outside the root above, so it needs the tokens itself. */}
        <SheetContent side="right"
          className="vizora-reference-controls flex h-dvh w-full max-w-none flex-col gap-0 border-0 bg-[var(--bg-page)] p-0 text-[var(--ink-dashboard)] sm:w-[min(35rem,90vw)] sm:max-w-none"
          overlayClassName="bg-[rgba(17,17,17,0.28)]"
          closeClassName="hidden"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const previous = opener.current;
            if (previous?.isConnected && previous !== document.body) previous.focus();
            else searchRef.current?.focus();
          }}>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-rule)] bg-[var(--bg-page)] p-3">
            <button type="button" className={btnSecondary} onClick={closeDetails}>
              <ArrowLeft aria-hidden="true" /> Back to sessions
            </button>
            <SheetTitle className="sr-only">Session details</SheetTitle>
            <SheetDescription className="sr-only">{selectedSession?.title ?? "Session details"}</SheetDescription>
          </div>
          {selectedSession && <SessionDetail
            key={selectedSession.id}
            session={selectedSession}
            url={sessionUrl(selectedSession)}
            busyAction={busyAction}
            copied={copiedKey === selectedSession.id}
            onCopy={() => void copy(sessionUrl(selectedSession), selectedSession.id, "Session link copied")}
            onPublish={() => void changePublicAccess(selectedSession, "publish")}
            onUnpublish={() => void changePublicAccess(selectedSession, "unpublish")}
            onRevoke={() => setRevokeTarget(selectedSession)}
            onDuplicate={() => void duplicateSession(selectedSession)}
            onArchive={() => setArchiveTarget(selectedSession)}
            onReopen={() => void updateStatus(selectedSession, "active")}
          />}
        </SheetContent>
      </Sheet>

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

function SessionDetail({
  session,
  url,
  busyAction,
  copied,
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
  const [activeTab, setActiveTab] = useState("overview");
  const state = availability[session.status] ?? availability.archived;
  const published = session.public_access === "published";
  const summary = [
    ["Customer", session.customer_name || "Not provided"],
    ["Contact", session.customer_phone || session.customer_email || "Not provided"],
    ["Selected products", `${session.products.length} ${session.products.length === 1 ? "item" : "items"}`],
    ["Latest estimate", "View estimates"],
  ];
  const tabTrigger = "-mb-px min-h-0 rounded-none border-b-2 border-transparent px-0 py-[11px] text-[13px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] data-[state=active]:border-[var(--accent-tan)] data-[state=active]:text-[var(--ink-primary)]";
  const panel = "flex-1 overflow-y-auto p-5";

  return (
    <article className="flex min-h-0 flex-1 flex-col">
      <Tabs value={activeTab} onValueChange={setActiveTab} activationMode="manual" className="@container flex min-h-0 flex-1 flex-col">
        <div className="shrink-0 border-b border-[var(--border-rule)] bg-[var(--bg-page)]">
          <header className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">Session preview</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h2 className="min-w-0 break-words text-xl font-semibold leading-tight tracking-[-0.025em] text-[var(--ink-primary)]">{session.title}</h2>
                <span className={cn(chip, state.className)}>{state.label}</span>
              </div>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">{session.customer_name || "Customer"}{session.assigned_salesperson ? ` · ${session.assigned_salesperson}` : ""}</p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="More session actions" className="size-8 min-h-8 shrink-0 border-transparent bg-transparent" loading={isBusy}>
                  <MoreHorizontal className="size-4" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {published ? (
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
          <TabsList aria-label="Session details" className="gap-5 bg-transparent px-5">
            <TabsTrigger value="overview" className={tabTrigger}>Overview</TabsTrigger>
            <TabsTrigger value="customer" className={tabTrigger}>Selections</TabsTrigger>
            <TabsTrigger value="estimates" className={tabTrigger}>Estimates</TabsTrigger>
            <TabsTrigger value="activity" className={tabTrigger}>Activity</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className={panel}>
          <div className="grid gap-4">
            <section className={cn(card, "grid gap-3.5 p-4 shadow-[0_4px_16px_rgba(17,17,17,0.03)]")}>
              <h3 className={sectionLabel}>Session summary</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
                {summary.map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-[11px] text-[var(--ink-muted)]">{label}</dt>
                    <dd className="mt-1 break-words text-xs font-medium text-[var(--ink-primary)]">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section className={cn(card, "grid gap-3.5 p-4 shadow-[0_4px_16px_rgba(17,17,17,0.03)]")}>
              <h3 className={sectionLabel}>Shortlisted finishes</h3>
              <SelectionSummary sessionId={session.id} vendorId={session.vendor_id} products={session.products} />
            </section>
          </div>
        </TabsContent>

        <TabsContent value="customer" className={panel}>
          <SelectionSummary sessionId={session.id} vendorId={session.vendor_id} products={session.products} />
        </TabsContent>

        <TabsContent value="activity" className={panel}>
          <SessionActivity session={session} />
        </TabsContent>

        <TabsContent value="estimates" className={panel}>
          <SessionEstimates sessionId={session.id} vendorId={session.vendor_id} />
        </TabsContent>
      </Tabs>
      <footer className="flex shrink-0 items-center justify-between gap-2.5 border-t border-[var(--border-rule)] bg-[var(--bg-page)] px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button type="button" className={btnSecondary} onClick={published ? onCopy : onPublish}>
          {published ? "Copy customer link" : "Publish customer link"}
        </button>
        <button type="button" className={btnAccent} onClick={() => setActiveTab("estimates")}>
          Prepare Estimate
        </button>
      </footer>
    </article>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}