"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { useRef, useState } from "react";
import { ErrorState } from "@/components/app/workspace-feedback";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { useSessionEstimates } from "./use-session-estimates";
import { Button } from "@/components/ui/button";
import { workspaceFetch } from "@/lib/client-api";
import type { EstimateRequest } from "@/lib/types";
import type { EstimateReference } from "@/lib/estimates/service";

export function SessionEstimates({ sessionId, vendorId, estimateRequest }: { sessionId: string; vendorId: string; estimateRequest?: EstimateRequest }) {
  const router = useRouter();
  const path = `/sessions/${sessionId}/estimates`;
  const api = `/api${path}`;
  const drafts = useSessionEstimates(sessionId, vendorId);
  const linked = estimateRequest && drafts.data?.find(d => d.request_event_id === estimateRequest.id);
  const active = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  async function create(revision: number, requestId?: string) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setFailure("");
    try {
      const estimate = await workspaceFetch<EstimateReference>(vendorId, api, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision, requestId }),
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
      {estimateRequest && <Card className="grid gap-3 border-accent p-4">
        <div>
          <h3 className="text-h4 font-semibold">Customer estimate request</h3>
          <p className="text-caption text-body">{new Date(estimateRequest.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
        </div>
        <ul className="grid max-h-56 gap-2 overflow-y-auto text-detail">
          {estimateRequest.items.map(item => <li key={item.id} className="grid [overflow-wrap:anywhere]">
            <strong>{item.name}</strong><span className="text-caption text-body">{[item.sku, item.finish].filter(Boolean).join(" · ")}</span>
          </li>)}
        </ul>
        {linked ? <Button asChild><Link href={path + "/" + linked.id}>Open requested estimate</Link></Button> :
          <Button disabled={!drafts.data || drafts.isError || drafts.isPaused || busy}
            onClick={() => void create((drafts.data?.[0]?.revision ?? 0) + 1, estimateRequest.id)}>
            Prepare requested estimate
          </Button>}
      </Card>}
      {drafts.isPaused && <p role="status" className="text-detail text-muted">Offline. Reconnect to check the latest estimates.</p>}
      {drafts.isPending && !drafts.isPaused && <p role="status" className="text-detail text-muted">Loading estimates…</p>}
      {drafts.isError && <ErrorState title="Couldn’t load estimates" description="Try loading the estimate list again." onRetry={() => void drafts.refetch()} />}
      {drafts.data && !drafts.isError && !drafts.isPaused && (
        <div className="flex flex-wrap items-center gap-2">
          {drafts.data[0] && (
            <Button asChild>
              <Link href={`${path}/${drafts.data[0].id}`}>Open Latest Estimate</Link>
            </Button>
          )}
          <Button variant={drafts.data[0] ? "outline" : "default"} loading={busy}
            onClick={() => void create((drafts.data[0]?.revision ?? 0) + 1)}>
            {estimateRequest ? "New draft from confirmed items" : failure ? "Retry estimate creation" : drafts.data[0] ? "Create New Draft" : "Create Estimate"}
          </Button>
        </div>
      )}
      {failure && <p role="alert" className="text-detail text-destructive">{failure}</p>}
      {drafts.data?.length === 0 && (
        <Card className="p-4 text-detail text-muted">No estimates have been created for this session.</Card>
      )}
      {!!drafts.data?.length && (
        <Card className="mt-2 overflow-hidden">
          <h3 className="border-b border-hairline px-4 py-3 text-detail font-semibold">Estimate revisions</h3>
          <ul className="divide-y divide-hairline">
            {drafts.data.map((draft, index) => (
              <li key={draft.id}>
                <Link
                  href={`${path}/${draft.id}`}
                  prefetch={false}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-surface-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring"
                >
                  <div className="grid min-w-0 flex-1 gap-1">
                    <span className="flex flex-wrap items-center gap-2 text-detail font-semibold">
                      EST-{draft.estimate_number}
                      {index === 0 && <Badge variant="accent">Latest</Badge>}
                      <Badge variant="outline" className="capitalize">{draft.status.replaceAll("_", " ")}</Badge>
                    </span>
                    <span className="text-caption text-muted">
                      Revision {draft.revision} · <time dateTime={draft.created_at}>
                        {new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(draft.created_at))}
                      </time>
                    </span>
                  </div>
                  <span className="max-w-[40%] break-words text-right text-detail tabular-nums">
                    {draft.grand_total === null
                      ? <span className="text-caption text-muted">Total pending</span>
                      : `${draft.currency} ${draft.grand_total}`}
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
