import type { SessionEventType } from "@/lib/types";

export type InsightSession = {
  sale?: import("./sale").Sale | null;
  sale_version?: number;
  id: string;
  title: string;
  customer_name: string | null;
  customer_phone?: string | null;
  status: string;
  created_at: string;
  assigned_salesperson?: string | null;
  public_access?: string;
  follow_up_handled_through?: string | null;
  last_opened_at: string | null;
};

export type InsightEvent = {
  id: string;
  session_id: string;
  event_type: SessionEventType;
  product_id: string | null;
  selected: string | null;
  estimateId?: string | null;
  decision?: string | null;
  selection_version?: number | null;
  created_at: string;
};

// Postgres timestamps can differ within one JavaScript millisecond.
function compareTime(a: string, b: string) {
  const micros = (time: string) => Number((time.match(/\.(\d+)/)?.[1] ?? "").padEnd(6, "0").slice(3, 6));
  return Date.parse(a) - Date.parse(b) || micros(a) - micros(b);
}

const day = 86_400_000;
export type InsightDays = 7 | 30 | 90;

export function insightStart(days: InsightDays, now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (days - 1) * day);
}

type Signal = "pricing" | "accepted" | "revision" | "note" | "confirmed" | "choices" | "alternative" | "discussion" | "revisit" | "unopened";
export type FollowUp = { signal: Signal; session: InsightSession; status: string; priority: number; time: string; estimateId?: string };

// Dashboard passes the reporting window. Customer Sessions passes the complete history.
export function sessionActivity(session: InsightSession, history: InsightEvent[], viewed: boolean, end: number) {
  const followUps: FollowUp[] = [];
  const saved = new Map<string, InsightEvent>();
  const discussed = new Map<string, InsightEvent>();
  const decisions = new Map<string, InsightEvent>();
  const after = session.follow_up_handled_through;
  const pending = (e: InsightEvent) => !after || compareTime(e.created_at, after) > 0;
  let notes = 0, newNotes = 0;
  let last = session.created_at;
  let quoteSignal: InsightEvent | undefined;
  let lastNote: string | undefined;
  let reopened = false;
  // Selection versions order concurrent edits. Revisit events have no version.
  history.sort((a, b) => (a.selection_version ?? -1) - (b.selection_version ?? -1) ||
    compareTime(a.created_at, b.created_at) || a.id.localeCompare(b.id));
  for (const event of history) {
    const id = event.product_id;
    if (compareTime(event.created_at, last) > 0) last = event.created_at;
    if (event.event_type === "estimate_requested" || event.event_type === "estimate_accepted" || event.event_type === "estimate_changes_requested") {
      if (!quoteSignal || compareTime(event.created_at, quoteSignal.created_at) > 0) quoteSignal = event;
    }
    if (event.event_type === "note_added") {
      notes++;
      if (pending(event)) {
        newNotes++;
        if (!lastNote || compareTime(event.created_at, lastNote) > 0) lastNote = event.created_at;
      }
    }
    if (event.event_type === "revisit" && pending(event)) reopened = true;
    if (!id) continue;
    if (event.event_type === "discussed") {
      if (event.selected === "false") discussed.delete(id);
      else discussed.set(id, event);
    }
    if (event.event_type === "product_shortlisted") {
      decisions.delete(id);
      if (event.selected === "false") saved.delete(id);
      else saved.set(id, event);
    }
    if (event.event_type === "product_decision" && event.decision) {
      // The original shortlist may predate the reporting window.
      decisions.set(id, event);
      if (event.decision === "excluded") saved.delete(id);
      else saved.set(id, event);
    }
  }
  const hasInterest = Boolean(quoteSignal || notes || saved.size || discussed.size);
  const result = { saved, hasInterest, followUps };
  if (session.status !== "active") return result;
  if (session.sale) {
    // Links stay live. Surface explicit new requests without undoing a booked sale.
    const fresh = quoteSignal && pending(quoteSignal) && compareTime(quoteSignal.created_at, session.sale.closedAt) > 0;
    if (fresh || (newNotes && history.some(e => e.event_type === "note_added" && compareTime(e.created_at, session.sale!.closedAt) > 0))) {
      followUps.push({ session, time: last, priority: -1, signal: fresh ? "pricing" : "note", status: fresh ? "Estimate update after close" : "New note after close" });
    }
    return result;
  }
  const changes = [...decisions.values()].filter(pending);
  const shortlist = [...saved.values()].filter(pending);
  const discussion = [...discussed.values()].filter(pending);
  function suggest(status: string, priority: number, signal: Signal) {
    followUps.push({ session, status, priority, signal, time: last });
  }
  if (quoteSignal && pending(quoteSignal) && (!lastNote || compareTime(quoteSignal.created_at, lastNote) >= 0)) {
    if (quoteSignal.event_type === "estimate_requested") suggest("Estimate requested", -1, "pricing");
    else followUps.push({
      session, time: last, priority: -2, estimateId: quoteSignal.estimateId ?? undefined,
      signal: quoteSignal.event_type === "estimate_accepted" ? "accepted" : "revision",
      status: quoteSignal.event_type === "estimate_accepted" ? "Estimate accepted" : "Changes requested",
    });
  }
  else if (newNotes) suggest(newNotes === 1 ? "1 customer note" : newNotes + " customer notes", 0, "note");
  else if (changes.length) {
    const labels: Record<string, string> = {
      confirmed: "Product confirmed", alternative: "Alternative requested", excluded: "Product excluded",
      undecided: "Still deciding", selected: "Product selected",
    };
    if (changes.length > 1 && changes.every(event => event.decision === "confirmed")) {
      suggest(changes.length + " products confirmed", 1, "confirmed");
    } else suggest(changes.length === 1 ? labels[changes[0].decision!] ?? "Decision updated" : changes.length + " decisions updated", 1,
      changes.some(event => event.decision === "alternative") ? "alternative" :
        changes.length === 1 && changes[0].decision === "confirmed" ? "confirmed" : "choices");
  }
  else if (shortlist.length) suggest(shortlist.length + " shortlisted", 1, "choices");
  else if (discussion.length) suggest(discussion.length + " marked for discussion", 2, "discussion");
  else if (reopened) suggest("Opened again", 3, "revisit");
  else if (!after && !history.length && !viewed && session.public_access === "published" &&
    !session.last_opened_at && end - Date.parse(session.created_at) >= 2 * day) suggest("Still unopened", 4, "unopened");
  return result;
}

export function summarizeShowroom(sessions: InsightSession[], events: InsightEvent[], days: InsightDays, now: Date) {
  const start = insightStart(days, now).getTime();
  const bucketDays = days === 7 ? 1 : days === 30 ? 3 : 7;
  const buckets = Array.from({ length: Math.ceil(days / bucketDays) }, (_, index) => ({
    date: new Date(start + index * bucketDays * day).toISOString().slice(0, 10),
    started: 0,
    viewed: new Set<string>(),
  }));
  const activity = new Map<string, InsightEvent[]>();
  const viewed = new Set<string>();
  const newlyStarted = new Set<string>();
  const knownSessions = new Set(sessions.map(session => session.id));
  const end = now.getTime();
  function bucket(timestamp: string) {
    const time = Date.parse(timestamp);
    return time >= start && time <= end ? buckets[Math.floor((time - start) / (bucketDays * day))] : undefined;
  }

  for (const session of sessions) {
    const period = bucket(session.created_at);
    if (!period) continue;
    newlyStarted.add(session.id);
    period.started++;
  }

  for (const event of events) {
    const period = bucket(event.created_at);
    if (!period || !knownSessions.has(event.session_id)) continue;
    if (event.event_type === "session_opened") {
      viewed.add(event.session_id);
      period.viewed.add(event.session_id);
    } else {
      const history = activity.get(event.session_id) ?? [];
      history.push(event);
      activity.set(event.session_id, history);
    }
  }

  const popular = new Map<string, number>();
  const followUps: FollowUp[] = [];
  const shortlisted: string[] = [];
  let interested = 0, newlyViewed = 0, newlyInterested = 0;
  for (const session of sessions) {
    const history = activity.get(session.id) ?? [];
    const { saved, hasInterest, followUps: suggestions } = sessionActivity(session, history, viewed.has(session.id), end);
    followUps.push(...suggestions);
    if (saved.size && session.status === "active" && !session.sale) shortlisted.push(session.id);
    for (const id of saved.keys()) popular.set(id, (popular.get(id) ?? 0) + 1);
    if (hasInterest) interested++;
    if (newlyStarted.has(session.id) && viewed.has(session.id)) {
      newlyViewed++;
      if (hasInterest) newlyInterested++;
    }

  }

  return {
    shortlisted, started: newlyStarted.size, newlyViewed, newlyInterested, viewed: viewed.size, interested,
    active: sessions.filter(session => !session.sale && session.status === "active").length,
    trend: buckets.map(bucket => ({ date: bucket.date, started: bucket.started, viewed: bucket.viewed.size })),
    popular: [...popular].sort(([idA, a], [idB, b]) => b - a || idA.localeCompare(idB)).slice(0, 5),
    followUps: followUps.sort((a, b) => a.priority - b.priority ||
      (a.priority === 4 ? Date.parse(a.time) - Date.parse(b.time) : Date.parse(b.time) - Date.parse(a.time))),
  };
}
