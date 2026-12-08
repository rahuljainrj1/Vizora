"use client";

import Link from "next/link";
import {
  Archive,
  Check,
  Copy,
  CopyPlus,
  MessageCircle,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { useCopyToClipboard, useToast } from "@/components/app/toast";
import {
  ErrorState,
  WorkspaceLoading,
} from "@/components/app/workspace-feedback";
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

const statusOptions = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "archived", label: "Archived" },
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
  function showSessionList() {
    setSelectedId(null);
    requestAnimationFrame(() => searchRef.current?.focus());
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
  const createAction = (
    <Button variant="ink" className="min-h-[34px] rounded-full border-[#141414] bg-[#141414] px-3.5 text-[12.5px] font-medium text-white hover:border-[#2a2a2a] hover:bg-[#2a2a2a]" asChild>
      <Link href="/sessions/create">
        <Plus className="size-3.5" aria-hidden="true" />
        New Session
      </Link>
    </Button>
  );

  return (
    <section aria-labelledby="customer-sessions-heading" className="flex h-[calc(100dvh-3.75rem)] min-h-0 flex-col overflow-hidden bg-[#f7f6f8] text-[15px] text-[#151515] max-[560px]:text-[14px]">
      <header className="mx-auto flex w-full max-w-[1400px] shrink-0 flex-wrap items-end justify-between gap-3 bg-transparent px-4 pt-5 pb-[18px] sm:px-6">
        <div>
          <h2 id="customer-sessions-heading" className="text-xl font-semibold leading-[1.25] tracking-[-0.02em] text-[#111]">
            Sessions
          </h2>
          <p className="mt-1 text-[12.5px] text-[#777]">Active showroom consultations, product selections, and quote handoffs.</p>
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
        <div className="min-h-0 flex-1 overflow-auto bg-[#f7f6f8]">
          <section aria-label="Customer session list" className="mx-auto min-h-full w-full max-w-[1400px] p-4 sm:px-6">
            <div className="overflow-hidden rounded-[14px] border border-[#e6e6e6] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eee] bg-white px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                {statusOptions.map((option) => (
                    <button key={option.value} type="button" aria-pressed={status === option.value} onClick={() => setStatus(option.value)}
                      className={cn("rounded-[20px] border px-[11px] py-1 text-xs leading-4 transition-colors duration-150", status === option.value ? "border-[#111] bg-[#111] text-white" : "border-[#e6e6e6] bg-white text-[#777] hover:border-[#ddd] hover:text-[#111]")}>{option.label}</button>
                  ))}
                </div>
                <label className="relative block w-[190px] max-w-full">
                  <span className="sr-only">Filter sessions</span>
                  <Search className="pointer-events-none absolute left-[11px] top-1/2 size-[14px] -translate-y-1/2 text-[#999]" aria-hidden="true" />
                  <Input ref={searchRef} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter sessions..."
                    className="h-[30px] min-h-0 rounded-[20px] border-[#ddd] bg-white py-0 pl-9 pr-3 text-xs leading-4 shadow-none focus:ring-0" />
                </label>
              </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] border-collapse text-left">
                    <thead className="bg-[#f7f7f7]">
                      <tr>{["Session / Project", "Customer", "Salesperson", "Selections", "Estimate", "Status", "Updated"].map((heading) => <th key={heading} className="whitespace-nowrap border-b border-[#eee] px-[14px] py-[11px] text-[12px] font-semibold text-[#777]">{heading}</th>)}</tr>
                    </thead>
                    <tbody>
                      {filteredSessions.map((session) => <tr key={session.id} onClick={() => setSelectedId(session.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") setSelectedId(session.id); }} tabIndex={0} className="cursor-pointer transition-colors hover:bg-[#fafafa] focus-visible:outline-2 focus-visible:outline-accent">
                        <td className="border-b border-[#eee] px-[14px] py-[12px] align-middle"><span className="block font-semibold text-[#111]">{session.title}</span><span className="block text-[12px] text-[#777]">{session.id.slice(0, 8)}</span></td>
                        <td className="border-b border-[#eee] px-[14px] py-[12px] text-[14px]">{session.customer_name || "—"}</td>
                        <td className="border-b border-[#eee] px-[14px] py-[12px] text-[14px]">{session.assigned_salesperson || "—"}</td>
                        <td className="border-b border-[#eee] px-[14px] py-[12px] text-[14px]">{session.products.length} items</td>
                        <td className="border-b border-[#eee] px-[14px] py-[12px] text-[14px]">—</td>
                        <td className="border-b border-[#eee] px-[14px] py-[11px]"><Badge variant="outline" className={cn("rounded-full px-[9px] py-0.5 text-[11px] leading-4 capitalize", session.status === "active" && "border-[#d5efe1] bg-[#d5efe1] text-[#3d7a54]")}>{session.status}</Badge></td>
                        <td className="border-b border-[#eee] px-[14px] py-[12px] text-[13px] text-[#777]">{formatDate(session.updated_at)}</td>
                      </tr>)}
                      {!filteredSessions.length && <tr><td colSpan={7} className="px-5 py-9 text-center text-sm text-[#777]">No sessions match this filter.</td></tr>}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center justify-between border-t border-[#eee] px-4 py-[12px] text-[13px] text-[#777] max-[560px]:text-[12px]"><span>Showing {filteredSessions.length} of {sessions.length} sessions</span><span>Sorted by last activity</span></div>
              </div>

          </section>
          {selectedSession ? (
            <>
              <button aria-label="Close session details" onClick={showSessionList} className="fixed inset-0 z-[60] cursor-default bg-[rgba(17,17,17,0.28)]" />
              <aside aria-label="Session details" style={{
                "--canvas": "#f7f6f8", "--surface-soft": "#ffffff", "--surface-card": "#fdfcfe",
                "--surface-elevated": "#f8f6f8", "--hairline": "#e6e6e6", "--hairline-strong": "#dddddd",
                "--ink": "#151515", "--body": "#55514f", "--body-strong": "#292522", "--muted": "#777777",
                "--on-primary": "#ffffff", "--accent": "#806044", "--accent-hover": "#6d5038",
                "--accent-soft": "#f5eee7", "--accent-border": "#dfcbb8", "--warning": "#8a6d3b",
                "--warning-soft": "#f5eee2", "--danger": "#b04a4a", "--danger-soft": "#fdeeee",
                "--success": "#3d7a54", "--success-soft": "#eaf5ee",
              } as CSSProperties} className="fixed inset-y-0 right-0 z-[70] flex h-dvh w-[560px] max-w-full flex-col border-l border-[#e6e6e6] bg-white text-[#151515] shadow-[0_20px_50px_rgba(17,17,17,0.14)]">
            <SessionDetail
              key={selectedSession.id}
              session={selectedSession}
              url={sessionUrl(selectedSession)}
              busyAction={busyAction}
              copied={copiedKey === selectedSession.id}
              onClose={showSessionList}
              onCopy={() => void copy(sessionUrl(selectedSession), selectedSession.id, "Session link copied")}
              onPublish={() => void changePublicAccess(selectedSession, "publish")}
              onUnpublish={() => void changePublicAccess(selectedSession, "unpublish")}
              onRevoke={() => setRevokeTarget(selectedSession)}
              onDuplicate={() => void duplicateSession(selectedSession)}
              onArchive={() => setArchiveTarget(selectedSession)}
              onReopen={() => void updateStatus(selectedSession, "active")}
            />
              </aside>
            </>
          ) : null}
        </div>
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

function SessionDetail({
  session,
  url,
  busyAction,
  copied,
  onClose,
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
  onClose: () => void;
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

  return (
    <article className="flex min-h-0 flex-1 flex-col">
      <Tabs value={activeTab} onValueChange={setActiveTab} activationMode="manual" className="@container flex min-h-0 flex-1 flex-col">
        <div className="shrink-0 border-b border-[#eeeeee] bg-[#fdfcfe]">
          <header className="flex items-start justify-between gap-3 border-b border-[#eee] px-5 py-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="min-w-0 break-words text-[18px] font-semibold leading-tight tracking-tight text-[#111]">{session.title}</h2>
                <Badge variant="outline" className={cn("rounded-full px-[9px] py-0.5 capitalize", session.status === "active" && "border-[#d5efe1] bg-[#d5efe1] text-[#3d7a54]")}>{session.status}</Badge>
              </div>
              <p className="mt-1 text-[13px] text-[#777]">{session.customer_name || "Customer"}{session.assigned_salesperson ? ` · ${session.assigned_salesperson}` : ""}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="More session actions" className="size-8 min-h-8 border-transparent bg-transparent" loading={isBusy}>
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
            <Button variant="ghost" size="icon" aria-label="Close session details" className="size-8 min-h-8 border-transparent bg-transparent" onClick={onClose}>
              <X className="size-4" aria-hidden="true" />
            </Button>
            </div>
          </header>
          <TabsList aria-label="Session details" className="gap-[18px] bg-[#fdfcfe] px-5">
            <TabsTrigger value="overview" className="min-h-0 px-0 py-[11px] text-[14px]">Overview</TabsTrigger>
            <TabsTrigger value="customer" className="min-h-0 px-0 py-[11px] text-[14px]">Selections</TabsTrigger>
            <TabsTrigger value="estimates" className="min-h-0 px-0 py-[11px] text-[14px]">Estimates</TabsTrigger>
            <TabsTrigger value="activity" className="min-h-0 px-0 py-[11px] text-[14px]">Activity</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="flex-1 overflow-y-auto p-[18px_20px]">
          <dl className="grid grid-cols-2 gap-3">
            {[
              ["Customer", session.customer_name || "Not provided"],
              ["Contact", session.customer_phone || session.customer_email || "Not provided"],
              ["Selected Products", `${session.products.length} items`],
              ["Latest Estimate", "View estimates"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-[10px] bg-[#f8f6f8] p-[10px_12px]">
                <dt className="mb-1 block text-[12px] text-[#777]">{label}</dt>
                <dd className="text-[14px] font-semibold text-[#111]">{value}</dd>
              </div>
            ))}
          </dl>
          <Card className="mt-4 overflow-hidden rounded-[10px] shadow-none">
            <div className="border-b border-[#eee] px-[18px] py-[14px] text-sm font-semibold text-[#111]">Shortlisted Finishes</div>
            <div className="p-4"><SelectionSummary sessionId={session.id} vendorId={session.vendor_id} products={session.products} /></div>
          </Card>
        </TabsContent>

        <TabsContent value="customer" className="flex-1 overflow-y-auto p-[18px_20px]">
          <SelectionSummary sessionId={session.id} vendorId={session.vendor_id} products={session.products} />
        </TabsContent>

        <TabsContent value="activity" className="flex-1 overflow-y-auto p-[18px_20px]">
          <SessionActivity session={session} />
        </TabsContent>

        <TabsContent value="estimates" className="flex-1 overflow-y-auto p-[18px_20px]">
          <SessionEstimates sessionId={session.id} vendorId={session.vendor_id} />
        </TabsContent>
      </Tabs>
      <footer className="flex shrink-0 items-center justify-between gap-[10px] border-t border-[#eee] bg-[#fdfcfe] px-5 py-3">
        <Button variant="outline" className="min-h-[38px] rounded-full px-[15px] text-[14px] font-medium" onClick={session.public_access === "published" ? onCopy : onPublish}>
          {session.public_access === "published" ? "Copy customer link" : "Publish customer link"}
        </Button>
        <Button variant="ink" className="min-h-[38px] rounded-full border-[#141414] bg-[#141414] px-[15px] text-[14px] font-medium text-white hover:border-[#2a2a2a] hover:bg-[#2a2a2a]" onClick={() => setActiveTab("estimates")}>
          Prepare Estimate
        </Button>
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
