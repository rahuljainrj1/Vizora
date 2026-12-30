"use client";

import { useQueryClient } from "@tanstack/react-query";
import { SessionSale } from "./session-sale";
import { actionHref, salesAction, withReminder } from "@/lib/sales-action";
import { SessionReminder, useReminders, dueLabel } from "@/components/app/reminders";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
  RotateCcw,
  Users,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useCopyToClipboard, useToast } from "@/components/app/toast";
import {
  EmptyState,
  ErrorState,
  InlineAlert,
  WorkspaceLoading,
} from "@/components/app/workspace-feedback";
import {
  isSessionSchemaMissing,
  SessionMigrationNotice,
} from "@/components/sessions/session-migration-notice";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SessionActivity } from "@/components/sessions/session-activity";
import { planNote, quantity } from "@/lib/railing-plan";
import { Button, buttonVariants, FilterPill } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
import { queryKeys, useInvalidateWorkspaceQueries, useSessionsQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";
import type {
  CustomerSession,
  CustomerSessionSummary,
} from "@/lib/types";

const btnAccent = buttonVariants({ variant: "warm", size: "compact" });
const btnSecondary = buttonVariants({ variant: "outline", size: "compact" });
const sectionLabel = "vizora-section-label";
const card = "vizora-panel";
const gutter = "vizora-page-gutter";
const cell = "border-b border-[var(--border-rule)] px-(--vizora-table-cell-inline) py-(--vizora-table-cell-block) align-middle text-detail text-[var(--ink-dashboard)]";

const availability = {
  active: { label: "Active", variant: "success" },
  archived: { label: "Archived", variant: "default" },
} as const;

const statusOptions = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "archived", label: "Archived" },
];

function EmptySessions() {
  return <EmptyState
    className="mx-(--vizora-page-gutter)"
    icon={<Users aria-hidden="true" size={22} />}
    title="No sessions yet"
    description="Create a session to share a product selection with a customer."
  />;
}

export function SessionsDashboard({ appUrl, initialStatus = "active", initialSessionId, initialTab = "overview" }: {
  appUrl: string;
  initialStatus?: "active" | "all";
  initialSessionId?: string;
  initialTab?: string;
}) {
  const {
    data = null,
    error: loadError,
    isLoading,
    isPaused,
    refetch,
  } = useSessionsQuery();
  const queries = useQueryClient();
  const invalidateWorkspaceQueries = useInvalidateWorkspaceQueries();
  const queueSessionStatus = useQueueSessionStatus();
  const { pushToast } = useToast();
  const { copy, copiedKey } = useCopyToClipboard();
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [status, setStatus] = useState<string>(initialStatus);
  const [selectedTab, setSelectedTab] = useState(initialTab);
  const { rows, now, compose } = useReminders();
  const reminders = useMemo(() => new Map(rows.map(row => [row.session_id, row])), [rows]);
  const actions = useMemo(() => new Map((data?.sessions ?? []).map(session => [
    session.id, session.status === "active" ? withReminder(session.nextAction === undefined ? salesAction(session) : session.nextAction, reminders.get(session.id)?.due_at, now) : null,
  ])), [data?.sessions, reminders, now]);
  const [selectedId, setSelectedId] = useState<string | null>(initialSessionId ?? null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<CustomerSessionSummary | null>(null);
  const sessionActions = useRef<HTMLButtonElement>(null);
  const restoreActionFocus = () => (sessionActions.current ?? searchRef.current)?.focus();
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
              session.assigned_salesperson ?? "",
              actions.get(session.id)?.label ?? "",
              actions.get(session.id)?.reason ?? "",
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
          (status === "active" ? (actions.get(first.id)?.rank ?? 99) - (actions.get(second.id)?.rank ?? 99) : 0) ||
          new Date(second.updated_at).getTime() -
          new Date(first.updated_at).getTime(),
      );
  }, [data?.sessions, query, status, actions]);

  const selectedSession =
    filteredSessions.find((session) => session.id === selectedId) ??
    null;

  function openSession(id: string, tab = "overview") {
    setSelectedTab(tab);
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
      void queries.invalidateQueries({queryKey: queryKeys.reminders});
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
      setSelectedTab("overview");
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
      className="flex vizora-workspace-height min-h-0 flex-col overflow-hidden bg-[var(--bg-page)] text-reading text-[var(--ink-dashboard)]">
      <header className={cn("vizora-page-heading shrink-0 py-(--vizora-page-top)", gutter)}>
        <div>
          <h2 id="customer-sessions-heading" className="text-h1 font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
            Sessions
          </h2>
        </div>
        <Link href="/sessions?create=1" className={btnAccent}>Create session</Link>
      </header>

      {isPaused && !data ? (
        <p className={cn("text-caption text-[var(--ink-secondary)]", gutter)}>No customer sessions have been cached for offline use.</p>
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
                <Input ref={searchRef} type="search" aria-label="Filter sessions" maxLength={120} value={query} placeholder="Customer, action or SKU"
                  onChange={(event) => setQuery(event.target.value)} className="desktop:w-60" />
              </div>
              <p className="sr-only" aria-live="polite">{filteredSessions.length} {filteredSessions.length === 1 ? "session" : "sessions"}</p>

              {filteredSessions.length === 0 ? <div className="p-4">
                <EmptyState compact title="No matching sessions">
                  <p>Change your search or filters to see more results.</p>
                  <button type="button" className={cn(btnSecondary, "mt-4")} onClick={clearFilters}>Clear filters</button>
                </EmptyState>
              </div> : <Table stackOnTouch aria-label="Customer sessions" className="w-full desktop:min-w-[820px] border-collapse text-left">
                  <thead role="rowgroup">
                    <tr role="row">{["Session / Project", "Customer", "Salesperson", "Selections", "Next action", "Status", "Updated"].map((heading) =>
                      <th role="columnheader" key={heading} scope="col" className="border-b border-[var(--border-rule)] bg-[var(--bg-chip)] px-(--vizora-table-cell-inline) py-2 text-caption font-semibold whitespace-nowrap text-[var(--ink-muted)] select-none">{heading}</th>)}
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {filteredSessions.map((session) => {
                      const active = selectedId === session.id;
                      const action = actions.get(session.id);
                      const scheduled = reminders.get(session.id);
                      const followUp = () => compose({ id: session.id, customer_name: session.customer_name,
                        customer_phone: session.customer_phone, title: session.title, action: session.nextAction });
                      const contact = action?.label === "Follow up now" || action?.label === "Follow up" || action?.label === "Plan follow-up";
                      const actionStyle = "inline-flex min-h-11 items-center text-left font-semibold text-accent hover:underline focus-visible:outline-2 focus-visible:outline-focus-ring";
                      const state = availability[session.status] ?? availability.archived;
                      return <tr role="row" key={session.id}
                        onClick={(event) => { if (!(event.target as HTMLElement).closest("button,a")) openSession(session.id); }}
                        className={cn("cursor-pointer transition-colors duration-[120ms] motion-reduce:transition-none hover:bg-[var(--bg-row-selected)] [&:last-child>td]:border-b-0 [&:last-child>th]:border-b-0",
                          active && "bg-[var(--bg-row-selected)]")}>
                        <th role="rowheader" scope="row" className={cn(cell, "font-normal")}>
                          <button type="button" aria-expanded={active} onClick={() => openSession(session.id)}
                            className="block text-left font-semibold break-words touch-layout:min-h-11 text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-focus-ring">{session.title}</button>
                          {session.sale && <span className="block text-caption text-body">{session.sale.result === "won" ? "Won" : "Lost"}</span>}
                        </th>
                        <TableCell label="Customer" className={cell}>{session.customer_name || "—"}</TableCell>
                        <TableCell label="Salesperson" className={cell}>{session.assigned_salesperson || "—"}</TableCell>
                        <TableCell label="Selections" className={cn(cell, "tabular-nums")}>{session.products.length} {session.products.length === 1 ? "item" : "items"}</TableCell>
                        <TableCell label="Next action" className={cell}>
                          {action ? <div className="grid min-w-0 justify-items-start">
                            <div className="flex flex-wrap items-center gap-x-2">
                            {action.estimateId
                              ? <Link className={actionStyle} href={actionHref(session.id, action)}>{action.label}</Link>
                              : <button type="button" className={actionStyle} onClick={() => {
                                  if (contact) followUp();
                                  else if (action.copyLink) void copy(sessionUrl(session), session.id, "Session link copied");
                                  else openSession(session.id, action.tab);
                                }}>{action.copyLink && copiedKey === session.id ? "Copied" : action.label}</button>}
                            {!contact && !session.sale && <button type="button" className="min-h-11 text-detail font-medium text-body hover:underline"
                              title="WhatsApp or schedule follow-up" aria-label={"Follow up with " + (session.customer_name || session.title)} onClick={followUp}>Follow up</button>}
                            </div>
                            <span className="text-caption text-body">{action.reason}{scheduled && !session.sale ? " · " + dueLabel(scheduled) : ""}</span>
                          </div> : session.sale ? "Closed" : session.status === "archived" ? "Archived" : "—"}
                        </TableCell>
                        <TableCell label="Status" className={cell}>{session.status === "active" ? state.label : <Badge size="compact" variant={state.variant}>{state.label}</Badge>}</TableCell>
                        <TableCell label="Updated" className={cn(cell, "whitespace-nowrap text-[var(--ink-secondary)]")}>{formatDate(session.updated_at)}</TableCell>
                      </tr>;
                    })}
                  </tbody>
                </Table>}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-rule)] px-4 py-2.5 text-caption text-[var(--ink-muted)]">
                <span>Showing {filteredSessions.length} of {sessions.length} sessions</span>
                <span>{status === "active" ? "Sorted by priority, then last activity" : "Sorted by last activity"}</span>
              </div>
            </section>
          </div>}
        </div>
      )}

      <Sheet open={Boolean(selectedSession)} onOpenChange={(open) => { if (!open) closeDetails(); }}>
        {/* The Sheet is portaled outside the root above, so it needs the tokens itself. */}
        <SheetContent side="right"
          className="vizora-reference-controls flex h-dvh w-full max-w-none flex-col gap-0 border-0 bg-[var(--bg-page)] p-0 text-[var(--ink-dashboard)] min-[481px]:w-[min(var(--vizora-detail-drawer-max),90vw)] sm:max-w-none"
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
            initialTab={selectedTab}
            actionsRef={sessionActions}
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

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke customer link?"
        description="This link will stop working permanently. Staff can still access the session and publish a new link."
        confirmLabel="Revoke link"
        busy={Boolean(busyAction)}
        restoreFocus={restoreActionFocus}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => { if (revokeTarget) void changePublicAccess(revokeTarget, "revoke"); }}
      />
      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive this session?"
        description={archiveTarget
          ? `“${archiveTarget.title}” will move to the archived list. Its products, shortlist, notes, and activity will be preserved.`
          : "The session will move to your archived list."}
        cancelLabel="Keep active"
        confirmLabel="Archive session"
        busy={Boolean(busyAction)}
        restoreFocus={restoreActionFocus}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => { if (archiveTarget) void updateStatus(archiveTarget, "archived"); }}
      >
        <InlineAlert tone="warning">You can reopen the session later from the Archived filter.</InlineAlert>
      </ConfirmDialog>
    </section>
  );
}

function SessionDetail({
  initialTab,
  session,
  url,
  busyAction,
  copied,
  onCopy,
  onPublish,
  onUnpublish,
  actionsRef,
  onRevoke,
  onDuplicate,
  onArchive,
  onReopen,
}: {
  initialTab: string;
  session: CustomerSessionSummary;
  url: string;
  busyAction: string | null;
  copied: boolean;
  onCopy: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
  actionsRef: React.Ref<HTMLButtonElement>;
  onRevoke: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onReopen: () => void;
}) {
  const whatsAppText = encodeURIComponent(
    `Here is your Vizora showroom session: ${url}`,
  );
  const isBusy = Boolean(busyAction?.startsWith(`${session.id}:`));
  const [activeTab, setActiveTab] = useState(initialTab);
  const state = availability[session.status] ?? availability.archived;
  const published = session.public_access === "published";
  const summary = [
    ["Customer", session.customer_name || "Not provided"],
    ["Contact", session.customer_phone || session.customer_email || "Not provided"],
    ["Selected products", `${session.products.length} ${session.products.length === 1 ? "item" : "items"}`],
    ["Latest estimate", "View estimates"],
  ];
  const tabTrigger = "-mb-px rounded-none border-b-2 border-transparent px-0 py-2 text-label font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] data-[state=active]:border-[var(--accent-tan)] data-[state=active]:text-[var(--ink-primary)]";
  const panel = "flex-1 overflow-y-auto px-(--vizora-page-gutter) py-4";

  return (
    <article className="flex min-h-0 flex-1 flex-col">
      <Tabs value={activeTab} onValueChange={setActiveTab} activationMode="manual" className="@container flex min-h-0 flex-1 flex-col">
        <div className="shrink-0 border-b border-[var(--border-rule)] bg-[var(--bg-page)]">
          <header className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
            <div className="min-w-0">
              <p className="text-caption font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">Session preview</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h2 className="min-w-0 break-words text-h3 font-semibold leading-tight tracking-[-0.025em] text-[var(--ink-primary)]">{session.title}</h2>
                <Badge size="compact" variant={state.variant}>{state.label}</Badge>
              </div>
              <p className="mt-1 text-caption text-[var(--ink-secondary)]">{session.customer_name || "Customer"}{session.assigned_salesperson ? ` · ${session.assigned_salesperson}` : ""}</p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button ref={actionsRef} variant="ghost" size="icon" aria-label="More session actions" loading={isBusy}>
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
          <TabsList aria-label="Session details" className="gap-2 bg-transparent px-3 sm:gap-5 sm:px-5">
            <TabsTrigger value="overview" className={tabTrigger}>Overview</TabsTrigger>
            <TabsTrigger value="customer" className={tabTrigger}>Selections</TabsTrigger>
            <TabsTrigger value="estimates" className={tabTrigger}>Estimates</TabsTrigger>
            <TabsTrigger value="activity" className={tabTrigger}>Activity</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className={panel}>
          <div className="grid gap-4">
            {session.kitchenReview && <section className={cn(card,"grid gap-3 p-4 text-detail")}>
              <h3 className={sectionLabel}>Kitchen design</h3>
              <p>{session.designApproval?"Design approved":"Awaiting complete design approval"} · {session.kitchenReview.version.slice(0,8).toUpperCase()}</p>
              <p className="whitespace-pre-wrap break-words">{session.kitchenReview.measurements}</p>
              {!!session.kitchenFeedback?.length&&<div className="grid gap-2"><strong>Customer design feedback</strong>
                {session.kitchenFeedback.map((note,i)=><p className="whitespace-pre-wrap break-words" key={i}>{note}</p>)}
                <p>Keep the previous proposal as an option in the editor, then share the revision for fresh approval.</p></div>}
            </section>}
            {session.railing_plan && <section className={cn(card, "grid gap-3 p-4 text-detail")}>
              <h3 className={sectionLabel}>Railing plan</h3>
              <p className="rounded-control bg-surface-soft p-3 font-medium">{session.designApproval
                ? "Design approved · " + session.designApproval.version.slice(0,8).toUpperCase() + " · " + new Date(session.designApproval.at).toLocaleString("en-IN")
                : "Awaiting complete design approval"}</p>
              <p className="whitespace-pre-wrap break-words">{planNote(session.railing_plan)}</p>
              {session.railing_plan.parts.map(part=>{
                const item = session.products.find(p => p.id === part.id);
                return <div key={part.id} className="border-t border-hairline pt-2">
                  <strong>{item?.name ?? "Unavailable product"}</strong>
                  <p>{[item?.options.find(o=>o.id===part.variant)?.label,part.basis,quantity(session.railing_plan!,part)].filter(Boolean).join(" · ")}</p>
                </div>;
              })}
            </section>}
            {session.sale_version !== undefined && <SessionSale session={session} />}
            {!session.sale && session.status === "active" && <SessionReminder id={session.id} name={session.customer_name || session.title} />}
            <section className={cn(card, "grid gap-3.5 p-4 shadow-[0_4px_16px_rgba(17,17,17,0.03)]")}>
              <h3 className={sectionLabel}>Session summary</h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
                {summary.map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-caption text-[var(--ink-muted)]">{label}</dt>
                    <dd className="mt-1 break-words text-caption font-medium text-[var(--ink-primary)]">{value}</dd>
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
          {session.status === "active" && session.recommendedProductIds && <Recommendations session={session} />}
          <SelectionSummary sessionId={session.id} vendorId={session.vendor_id} products={session.products} />
        </TabsContent>

        <TabsContent value="activity" className={panel}>
          <SessionActivity session={session} />
        </TabsContent>

        <TabsContent value="estimates" className={panel}>
          <SessionEstimates estimateRequest={session.estimateRequest} sessionId={session.id} vendorId={session.vendor_id} />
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
function Recommendations({ session }: { session: CustomerSessionSummary }) {
  const queries = useQueryClient();
  const { pushToast } = useToast();
  const [busy, setBusy] = useState(false);
  const ids = session.recommendedProductIds ?? [];
  async function update(productId: string, recommended: boolean) {
    setBusy(true);
    try {
      await workspaceFetch(session.vendor_id, `/api/sessions/${session.id}/selections`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, recommended }),
      });
      pushToast({ tone: "success", title: recommended ? "Showroom recommendation added" : "Recommendation removed" });
    } catch (error) {
      pushToast({ tone: "error", title: error instanceof Error ? error.message : "Couldn’t update recommendation." });
    } finally {
      await queries.invalidateQueries({ queryKey: queryKeys.sessions });
      setBusy(false);
    }
  }
  return <details className="mb-4 rounded-panel border border-hairline p-3">
    <summary className="cursor-pointer text-detail font-semibold">Recommend products to the customer ({ids.length})</summary>
    <p className="py-2 text-caption text-body">Checked products show a showroom recommendation on the customer link. Their choices stay unchanged.</p>
    {session.products.map(product => <label key={product.id} className="flex min-h-11 items-center gap-2 text-detail [overflow-wrap:anywhere]">
      <input type="checkbox" disabled={busy} checked={ids.includes(product.id)}
        onChange={event => void update(product.id, event.target.checked)} />
      {[product.name, product.finish_color, product.sku].filter(Boolean).join(" · ")}
    </label>)}
  </details>;
}
