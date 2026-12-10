"use client";

import { onlineManager, QueryClient, type Query } from "@tanstack/react-query";
import {
  PersistQueryClientProvider, type PersistedClient,
} from "@tanstack/react-query-persist-client";
import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { isTransientError } from "@/lib/client-api";
import { workspaceStorage } from "@/lib/workspace-storage";

const maxAge = 30 * 60_000;
const WorkspaceScope = createContext("");

export function useWorkspaceScope() {
  return useContext(WorkspaceScope);
}

onlineManager.setEventListener(setOnline => {
  if (typeof window === "undefined") return;
  const update = () => setOnline(navigator.onLine);
  update();
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
});

export function useWorkspaceOnline() {
  return useSyncExternalStore(
    onlineManager.subscribe,
    () => onlineManager.isOnline(),
    () => true,
  );
}

export function QueryProvider({ scope, access = "owner", children }: { scope: string; access?: "owner" | "sales"; children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: 5 * 60_000,
        retry: (attempt, error) => attempt < 1 && onlineManager.isOnline() && isTransientError(error),
      },
    },
  }));
  const [persistOptions] = useState(() => {
    const key = access === "sales" ? `queries:${scope}:sales` : `queries:${scope}`;
    return {
      maxAge,
      buster: "workspace-v2",
      dehydrateOptions: {
        shouldDehydrateQuery: (query: Query) =>
          query.meta?.persist === true && query.state.status === "success" &&
          Date.now() - query.state.dataUpdatedAt < maxAge,
        shouldDehydrateMutation: () => false,
      },
      persister: {
        persistClient: (data: PersistedClient) =>
          workspaceStorage("readwrite", store => store.put(data, key)).then(() => {}, () => {}),
        restoreClient: async () => {
          // Remove snapshots written by the old client, including other local workspace scopes.
          await workspaceStorage("readwrite", store => {
            const cursor = store.openCursor();
            cursor.onsuccess = () => {
              const entry = cursor.result;
              if (entry && typeof entry.key === "string") {
                if (entry.key.startsWith("queries:") && entry.value?.buster !== "workspace-v2") entry.delete();
                entry.continue();
              }
            };
            return cursor;
          }).catch(() => undefined);
          const saved = await workspaceStorage<PersistedClient | undefined>("readonly", store => store.get(key)).catch(() => undefined);
          if (saved) {
            saved.clientState.queries = saved.clientState.queries.filter(
              query => Date.now() - query.state.dataUpdatedAt < maxAge,
            );
          }
          return saved;
        },
        removeClient: () =>
          workspaceStorage("readwrite", store => store.delete(key)).catch(() => {}),
      },
    };
  });

  return (
    <WorkspaceScope.Provider value={scope}>
      <PersistQueryClientProvider client={client} persistOptions={persistOptions}>
        {children}
      </PersistQueryClientProvider>
    </WorkspaceScope.Provider>
  );
}
