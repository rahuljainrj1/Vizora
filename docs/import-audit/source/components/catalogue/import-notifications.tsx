"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useWorkspaceScope } from "@/components/app/query-provider";
import { useToast } from "@/components/app/toast";
import { apiFetch } from "@/lib/client-api";
import type { CatalogueJob } from "@/lib/catalogue/types";

type TrackedImport = { jobId: string; fileName: string; toastId: string };
const ImportNotifications = createContext<(jobId: string, fileName: string) => void>(() => {});
const documentsUrl = "/catalogue?tab=documents";

export function CatalogueImportNotifications({ children }: { children: ReactNode }) {
  const { pushToast, dismissToast } = useToast();
  const tracked = useRef(new Map<string, TrackedImport>());
  const toastIds = useRef(new Set<string>());
  const [imports, setImports] = useState<TrackedImport[]>([]);
  const track = useCallback((jobId: string, fileName: string) => {
    if (tracked.current.has(jobId)) return;
    const toastId = pushToast({ title: "Catalogue import queued", description: fileName, duration: null });
    toastIds.current.add(toastId);
    tracked.current.set(jobId, { jobId, fileName, toastId });
    setImports([...tracked.current.values()]);
  }, [pushToast]);
  const stop = useCallback((jobId: string, toastId: string) => {
    const entry = tracked.current.get(jobId);
    if (entry) toastIds.current.delete(entry.toastId);
    toastIds.current.add(toastId);
    tracked.current.delete(jobId);
    setImports([...tracked.current.values()]);
  }, []);
  useEffect(() => {
    const ids = toastIds.current;
    return () => ids.forEach(dismissToast);
  }, [dismissToast]);

  return <ImportNotifications.Provider value={track}>
    {children}
    {imports.map(entry => <ImportProgress key={entry.toastId} entry={entry} stop={stop} />)}
  </ImportNotifications.Provider>;
}

export function useCatalogueImportNotifications() {
  return useContext(ImportNotifications);
}

function ImportProgress({ entry, stop }: { entry: TrackedImport; stop: (jobId: string, toastId: string) => void }) {
  const { jobId, fileName, toastId } = entry;
  const { dismissToast, pushToast, updateToast } = useToast();
  const scope = useWorkspaceScope();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["catalogue-import-progress", scope, jobId, toastId],
    queryFn: async ({ signal }) => {
      const result = await apiFetch<{ jobs: CatalogueJob[] }>(
        `/api/catalogue?view=jobs&jobId=${encodeURIComponent(jobId)}`, { signal },
      );
      return result.jobs[0] ?? null;
    },
    refetchInterval: query => {
      const job = query.state.data;
      return job === undefined || job?.status === "queued" || job?.status === "processing" ? 4000 : false;
    },
    refetchIntervalInBackground: true,
  });
  const job = query.data;
  const status = job?.status;
  const progress = job?.progress;
  const errorMessage = job?.error_message;
  const documentId = job?.document_id;
  const count = job?.catalog_documents.catalogue_candidates?.[0]?.count;
  const isError = query.isError;
  useEffect(() => {
    const action = { href: documentsUrl, label: "View PDF imports" };
    if (isError) {
      updateToast(toastId, { title: "Waiting for import status", description: fileName, duration: null, action });
      return;
    }
    if (job === undefined || status === "queued") {
      updateToast(toastId, { title: "Catalogue import queued", description: fileName, duration: null });
      return;
    }
    if (status === "processing") {
      updateToast(toastId, { title: "Extracting catalogue products", description: fileName, progress, duration: null });
      return;
    }
    const reviewReady = status === "review_required" && !!documentId;
    const empty = status === "completed" && count === 0;
    const noResult = status === "failed" || !job || empty;
    dismissToast(toastId);
    const resultToast = pushToast({
      title: reviewReady ? "Catalogue ready for review" : empty ? "No products found" :
        status === "failed" ? "Catalogue import failed" : job ? "Catalogue import complete" : "Import status unavailable",
      description: errorMessage ? `${fileName} · ${errorMessage}` : fileName,
      tone: noResult ? "error" : "success",
      duration: 30000,
      action: reviewReady ? { href: `/catalogue?tab=review&document=${documentId}`, label: "Review products" } : action,
    });
    void queryClient.invalidateQueries({ queryKey: ["product-catalogue"] });
    stop(jobId, resultToast);
  }, [count, dismissToast, documentId, errorMessage, fileName, isError, job, jobId, progress, pushToast, queryClient, status, stop, toastId, updateToast]);

  return null;
}
