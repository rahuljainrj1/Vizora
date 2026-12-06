"use client";

import { useQuery } from "@tanstack/react-query";
import { workspaceFetch } from "@/lib/client-api";
import type { EstimateListItem } from "@/lib/estimates/service";

export function useSessionEstimates(sessionId: string, vendorId: string) {
  return useQuery({
    queryKey: ["session-estimates", vendorId, sessionId],
    queryFn: ({ signal }) => workspaceFetch<EstimateListItem[]>(vendorId, `/api/sessions/${sessionId}/estimates`, { signal }),
  });
}
