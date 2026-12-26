"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { workspaceFetch } from "@/lib/client-api";
import { useWorkspaceScope } from "@/components/app/query-provider";
import type { BootstrapData, CustomerSessionSummary, Vendor } from "@/lib/types";

export const queryKeys = {
  reminders: ["workspace", "follow-ups"] as const,
  navigation: ["workspace", "navigation"] as const,
  bootstrap: ["workspace", "bootstrap"] as const,
  sessions: ["workspace", "sessions"] as const,
  sessionActivity: (vendor: string, session: string) => ["workspace", "session", vendor, session, "activity"] as const,
  sessionSelections: (vendor: string, session: string) => ["workspace", "session", vendor, session, "selections"] as const,
  sessionEstimates: (vendor: string, session: string) => ["workspace", "session", vendor, session, "estimates"] as const,
};

export type SessionsResponse = {
  vendor: Vendor;
  sessions: CustomerSessionSummary[];
};

export function useBootstrapQuery(enabled = true) {
  const scope = useWorkspaceScope();
  return useQuery({
    queryKey: queryKeys.bootstrap,
    meta: { persist: true },
    gcTime: 30 * 60_000,
    enabled,
    queryFn: ({ signal }) => workspaceFetch<BootstrapData>(scope, "/api/bootstrap", { signal }),
  });
}

export function useSessionsQuery() {
  const scope = useWorkspaceScope();
  return useQuery({
    queryKey: queryKeys.sessions,
    staleTime: 0,
    queryFn: ({ signal }) => workspaceFetch<SessionsResponse>(scope, "/api/sessions", { signal }),
  });
}

export function useInvalidateWorkspaceQueries() {
  const queryClient = useQueryClient();

  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.navigation }),
      queryClient.invalidateQueries({ queryKey: queryKeys.bootstrap }),
      queryClient.invalidateQueries({ queryKey: queryKeys.sessions }),
    ]);
}

export function useWorkspaceMutation<TData, TVariables>({
  mutationFn,
  invalidateSessions = false,
}: {
  mutationFn: (variables: TVariables) => Promise<TData>;
  invalidateSessions?: boolean;
}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.bootstrap }),
        queryClient.invalidateQueries({ queryKey: queryKeys.navigation }),
      ]);
      if (invalidateSessions) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.sessions });
      }
    },
  });
}

export type NavigationSummary = {
  vendor: Pick<Vendor, "business_name" | "logo_url">;
  products?: number;
  catalogs?: number;
  sessions?: number;
};

export function useNavigationQuery() {
  const scope = useWorkspaceScope();
  return useQuery({
    queryKey: queryKeys.navigation,
    queryFn: ({ signal }) => workspaceFetch<NavigationSummary>(scope, "/api/workspace/navigation", { signal }),
    meta: { persist: true },
    gcTime: 30 * 60_000,
  });
}
