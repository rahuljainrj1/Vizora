"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useWorkspaceOnline, useWorkspaceScope } from "./query-provider";
import { ApiError, isTransientError, workspaceFetch } from "@/lib/client-api";
import { queryKeys } from "@/lib/queries";
import { workspaceStorage } from "@/lib/workspace-storage";
import type { CustomerSession } from "@/lib/types";

type StatusChange = {
  key: string;
  sessionId: string;
  status: "active" | "archived";
  expectedUpdatedAt: string;
  error?: string;
  needsReview?: boolean;
};

const queueKey = ["workspace", "session-status-queue"] as const;

function loadQueue(scope: string) {
  const prefix = `session-status:${scope}:`;
  return workspaceStorage<StatusChange[]>("readonly", store =>
    store.getAll(IDBKeyRange.bound(prefix, prefix + "\uffff")));
}

function sendStatus(scope: string, change: StatusChange, signal?: AbortSignal) {
  return workspaceFetch<CustomerSession>(scope, `/api/sessions/${change.sessionId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: change.status, expectedUpdatedAt: change.expectedUpdatedAt }),
    signal,
  });
}

export function useQueueSessionStatus() {
  const scope = useWorkspaceScope();
  const client = useQueryClient();
  const online = useWorkspaceOnline();
  return async (session: CustomerSession, status: StatusChange["status"]) => {
    const key = `session-status:${scope}:${session.id}:${session.updated_at}:${status}`;
    const change: StatusChange = { key, sessionId: session.id, expectedUpdatedAt: session.updated_at, status };
    try {
      await workspaceStorage("readwrite", store => store.add(change, key));
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "ConstraintError")) {
        if (!online) throw new Error("Browser storage is unavailable. Reconnect to update the session.");
        await sendStatus(scope, change);
        void client.invalidateQueries({ queryKey: queryKeys.sessions });
        void client.invalidateQueries({ queryKey: queryKeys.reminders });
        return "saved";
      }
    }
    await client.invalidateQueries({ queryKey: queueKey });
    return "queued";
  };
}

export function SessionSyncStatus() {
  const scope = useWorkspaceScope();
  const client = useQueryClient();
  const online = useWorkspaceOnline();
  const { data: queue } = useQuery({
    queryKey: queueKey,
    queryFn: () => loadQueue(scope),
    networkMode: "always",
    staleTime: 0,
    retry: false,
  });

  useEffect(() => {
    const pending = queue?.filter(change => !change.error) ?? [];
    if (!online || !pending.length) return;

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let retryDelay = 2_000;
    const refreshQueue = () => client.invalidateQueries({ queryKey: queueKey });

    async function replay() {
      let retry = false;
      let changed = false;
      for (const change of pending) {
        if (controller.signal.aborted) return;
        try {
          await sendStatus(scope, change, controller.signal);
        } catch (error) {
          if (controller.signal.aborted) return;
          if (isTransientError(error)) {
            retry = true;
            continue;
          }
          try {
            await workspaceStorage("readwrite", store => store.put({
              ...change,
              error: error instanceof Error ? error.message : "Session update failed.",
              needsReview: error instanceof ApiError && (error.status === 409 || error.status === 404),
            }, change.key));
            changed = true;
          } catch {
            retry = true;
          }
          continue;
        }
        try {
          await workspaceStorage("readwrite", store => store.delete(change.key));
          changed = true;
          void client.invalidateQueries({ queryKey: queryKeys.sessions });
          void client.invalidateQueries({ queryKey: queryKeys.reminders });
        } catch {
          retry = true;
        }
      }

      if (changed) await refreshQueue();
      if (retry && !controller.signal.aborted) {
        timer = setTimeout(() => void replay(), retryDelay);
        retryDelay = Math.min(60_000, retryDelay * 2);
      }
    }

    void replay();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [client, online, queue, scope]);

  if (!queue?.length) return null;

  const pending = queue.filter(change => !change.error);
  const failed = queue.filter(change => change.error);
  return (
    <div className="border-b border-hairline px-4 py-2 text-detail text-muted">
      {!!pending.length && <p role="status">{pending.length} session {pending.length === 1 ? "update waiting" : "updates waiting"} to sync.</p>}
      {failed.map(change => (
        <div key={change.key} role="alert" className="flex flex-wrap gap-x-3">
          <span>{change.error}</span>
          {!change.needsReview && <button type="button" className="underline" disabled={!online} onClick={async () => {
            try {
              await workspaceStorage("readwrite", store => store.put({ ...change, error: undefined }, change.key));
              await client.invalidateQueries({ queryKey: queueKey });
            } catch {
              // Keep the failure visible if storage is unavailable.
            }
          }}>Retry sync</button>}
          <button type="button" className="underline" onClick={async () => {
            try {
              await workspaceStorage("readwrite", store => store.delete(change.key));
              await Promise.all([
                client.invalidateQueries({ queryKey: queueKey }),
                client.invalidateQueries({ queryKey: queryKeys.sessions }),
              ]);
            } catch {
              // Keep the failure visible if storage is unavailable.
            }
          }}>Dismiss and refresh</button>
        </div>
      ))}
    </div>
  );
}
