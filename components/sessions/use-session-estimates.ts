"use client";

import { queryKeys } from "@/lib/queries";
import { useQuery } from "@tanstack/react-query";
import { workspaceFetch } from "@/lib/client-api";
import type { EstimateListItem } from "@/lib/estimates/service";

export function useSessionEstimates(sessionId: string, vendorId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.sessionEstimates(vendorId, sessionId),
    enabled,
    staleTime: 0,
    queryFn: ({ signal }) => workspaceFetch<EstimateListItem[]>(vendorId, `/api/sessions/${sessionId}/estimates`, { signal }),
  });
}
