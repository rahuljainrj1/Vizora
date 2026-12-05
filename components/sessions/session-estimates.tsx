"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { workspaceFetch } from "@/lib/client-api";
import type { EstimateReference } from "@/lib/estimates/service";

export function SessionEstimates({ sessionId, vendorId }: { sessionId: string; vendorId: string }) {
  const router = useRouter();
  const path = `/sessions/${sessionId}/estimates`;
  const api = `/api${path}`;
  const drafts = useQuery({
    queryKey: ["session-estimates", vendorId, sessionId],
    queryFn: () => workspaceFetch<EstimateReference[]>(vendorId, api),
  });
  const request = useRef<number | null>(null);
  const active = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  async function create(revision: number) {
    if (active.current) return;
    active.current = true;
    request.current ??= revision;
    setBusy(true);
    setFailure("");
    try {
      const estimate = await workspaceFetch<EstimateReference>(vendorId, api, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: request.current }),
      });
      void drafts.refetch();
      router.push(`${path}/${estimate.id}`);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Estimate creation failed.");
      active.current = false;
      setBusy(false);
    }
  }

  return (
    <section aria-label="Estimates" className="grid gap-2">
      {drafts.isPending && <p className="text-sm text-muted">Loading estimates…</p>}
      {drafts.isError && <Button variant="outline" onClick={() => void drafts.refetch()}>Retry loading estimates</Button>}
      {drafts.data && (
        <div className="flex flex-wrap items-center gap-2">
          {drafts.data[0] && (
            <Button asChild>
              <Link href={`${path}/${drafts.data[0].id}`}>Open Latest Estimate</Link>
            </Button>
          )}
          <Button variant={drafts.data[0] ? "outline" : "default"} loading={busy}
            onClick={() => void create((drafts.data[0]?.revision ?? 0) + 1)}>
            {failure ? "Retry estimate creation" : drafts.data[0] ? "Create New Draft" : "Create Estimate"}
          </Button>
        </div>
      )}
      {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
      {!!drafts.data?.length && (
        <details className="text-sm text-body">
          <summary className="cursor-pointer">Estimate history</summary>
          <ul className="mt-2 grid gap-1">
            {drafts.data.map((draft) => (
              <li key={draft.id}>
                <Link className="underline" href={`${path}/${draft.id}`}>
                  EST-{draft.estimate_number} · Revision {draft.revision} · <span className="capitalize">{draft.status}</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
