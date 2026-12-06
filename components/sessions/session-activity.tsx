"use client";

import { useQuery } from "@tanstack/react-query";
import { Clock3 } from "lucide-react";
import Link from "next/link";
import { ErrorState } from "@/components/app/workspace-feedback";
import { Card } from "@/components/ui/card";
import { workspaceFetch } from "@/lib/client-api";
import type { CustomerSessionSummary, SessionActivityEvent } from "@/lib/types";
import { useSessionEstimates } from "./use-session-estimates";

const activityLabels: Record<SessionActivityEvent["event_type"], string> = {
  session_opened: "Session opened",
  product_viewed: "Product viewed",
  product_shortlisted: "Shortlist updated",
  product_decision: "Customer decision updated",
  compare_opened: "Comparison opened",
  note_added: "Note added",
  discussed: "Discussion updated",
  revisit: "Customer returned",
};

type ActivityItem = {
  id: string;
  label: string;
  at: string;
  detail?: string;
  href?: string;
  note?: string;
};

function customerActivity(session: CustomerSessionSummary, events: SessionActivityEvent[]): ActivityItem[] {
  const names = new Map(session.products.map(({ id, name }) => [id, name]));
  return events.map((event) => ({
    id: event.id,
    label: activityLabels[event.event_type],
    at: event.created_at,
    detail: [event.product_id && names.get(event.product_id), "Customer link"].filter(Boolean).join(" · "),
  }));
}

export function SessionActivityPreview({ session }: { session: CustomerSessionSummary }) {
  return <ActivityTimeline items={customerActivity(session, session.events.slice(0, 2))} />;
}

export function SessionActivity({ session }: { session: CustomerSessionSummary }) {
  const events = useQuery({
    queryKey: ["session-activity", session.vendor_id, session.id],
    queryFn: ({ signal }) => workspaceFetch<SessionActivityEvent[]>(session.vendor_id, `/api/sessions/${session.id}/activity`, { signal }),
  });
  const estimates = useSessionEstimates(session.id, session.vendor_id);

  const notes = new Map(session.events.flatMap(({ id, event_type, metadata }) => {
    if (event_type !== "note_added" || !metadata || typeof metadata !== "object" || Array.isArray(metadata)) return [];
    const note = metadata.note;
    return typeof note === "string" && note.trim() ? [[id, note.trim()] as const] : [];
  }));
  const items: ActivityItem[] = customerActivity(session, events.data ?? []).map((item) => ({
    ...item,
    note: notes.get(item.id),
  }));
  for (const estimate of estimates.data ?? []) {
    const detail = `EST-${estimate.estimate_number} · Revision ${estimate.revision}`;
    const href = `/sessions/${session.id}/estimates/${estimate.id}`;
    items.push({
      id: estimate.id,
      at: estimate.created_at,
      label: estimate.revision === 1 ? "Estimate created" : "Estimate revision created",
      detail,
      href,
    });
    if (Date.parse(estimate.updated_at) > Date.parse(estimate.created_at)) {
      items.push({ id: `${estimate.id}-updated`, at: estimate.updated_at, label: "Estimate updated", detail, href });
    }
  }
  items.sort((first, second) => Date.parse(second.at) - Date.parse(first.at));

  return (
    <section aria-label="Recent activity" className="grid gap-3">
      {(events.isPending || estimates.isPending) && <p role="status" className="text-sm text-muted">Loading activity…</p>}
      {(events.isError || estimates.isError) && (
        <ErrorState
          title="Couldn’t load all activity"
          description="Try loading the session history again."
          onRetry={() => {
            if (events.isError) void events.refetch();
            if (estimates.isError) void estimates.refetch();
          }}
        />
      )}
      {(items.length > 0 || (events.isSuccess && estimates.isSuccess)) && <ActivityTimeline items={items} />}
    </section>
  );
}

const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

function ActivityTimeline({ items }: { items: ActivityItem[] }) {
  if (!items.length) {
    return <Card className="p-4 text-sm text-muted">No activity recorded yet.</Card>;
  }

  return (
    <Card>
      <ol className="divide-y divide-hairline">
        {items.map(({ id, label, at, detail, href, note }) => (
          <li key={id} className="flex items-start gap-3 p-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-control bg-surface-card text-muted">
              <Clock3 className="size-4" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3 gap-y-1">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{label}</p>
                {href ? (
                  <Link href={href} prefetch={false} className="text-xs text-accent underline">{detail}</Link>
                ) : (
                  <p className="text-xs text-muted">{detail}</p>
                )}
              </div>
              <time className="text-xs text-muted" dateTime={at}>{dateTime.format(new Date(at))}</time>
              {note && <p className="basis-full whitespace-pre-wrap break-words text-sm text-body">{note}</p>}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
