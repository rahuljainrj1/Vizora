import type { SessionEventType } from "@/lib/types";

export type InsightSession = {
  id: string;
  title: string;
  customer_name: string | null;
  status: string;
  created_at: string;
  last_opened_at: string | null;
};

export type InsightEvent = {
  id: string;
  session_id: string;
  event_type: SessionEventType;
  product_id: string | null;
  selected: string | null;
  created_at: string;
};

const day = 86_400_000;
export type InsightDays = 7 | 30 | 90;

export function insightStart(days: InsightDays, now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (days - 1) * day);
}

export function summarizeShowroom(sessions: InsightSession[], events: InsightEvent[], days: InsightDays, now: Date) {
  const start = insightStart(days, now).getTime();
  const bucketDays = days === 7 ? 1 : days === 30 ? 3 : 7;
  const buckets = Array.from({ length: Math.ceil(days / bucketDays) }, (_, index) => ({
    date: new Date(start + index * bucketDays * day).toISOString().slice(0, 10),
    started: 0,
    viewed: new Set<string>(),
  }));
  const activity = new Map<string, {
    notes: number;
    reopened: boolean;
    shortlisted: Map<string, InsightEvent>;
    discussed: Map<string, InsightEvent>;
    last: string;
  }>();
  const viewed = new Set<string>();
  const knownSessions = new Set(sessions.map(session => session.id));
  let started = 0;

  for (const session of sessions) {
    const index = Math.floor((Date.parse(session.created_at) - start) / (bucketDays * day));
    if (buckets[index]) {
      started++;
      buckets[index].started++;
    }
  }

  for (const event of events) {
    if (!knownSessions.has(event.session_id)) continue;
    const index = Math.floor((Date.parse(event.created_at) - start) / (bucketDays * day));
    if (!buckets[index]) continue;
    if (event.event_type === "session_opened") {
      viewed.add(event.session_id);
      buckets[index].viewed.add(event.session_id);
      continue;
    }
    let signals = activity.get(event.session_id);
    if (!signals) {
      signals = { notes: 0, reopened: false, shortlisted: new Map(), discussed: new Map(), last: event.created_at };
      activity.set(event.session_id, signals);
    }
    if (Date.parse(event.created_at) > Date.parse(signals.last)) signals.last = event.created_at;
    if (event.event_type === "note_added") signals.notes++;
    if (event.event_type === "revisit") signals.reopened = true;
    if (event.product_id && (event.event_type === "product_shortlisted" || event.event_type === "discussed")) {
      const changes = event.event_type === "product_shortlisted" ? signals.shortlisted : signals.discussed;
      const previous = changes.get(event.product_id);
      const difference = previous ? Date.parse(event.created_at) - Date.parse(previous.created_at) : 1;
      if (!previous || difference > 0 || (difference === 0 && event.id > previous.id)) changes.set(event.product_id, event);
    }
  }

  const popular = new Map<string, number>();
  const followUps: { session: InsightSession; status: string; priority: number; time: string }[] = [];
  let interested = 0;
  for (const session of sessions) {
    const signals = activity.get(session.id);
    const shortlist = [...(signals?.shortlisted.values() ?? [])].filter(event => event.selected !== "false");
    const discussed = [...(signals?.discussed.values() ?? [])].filter(event => event.selected !== "false");
    for (const event of shortlist) {
      const id = event.product_id!;
      popular.set(id, (popular.get(id) ?? 0) + 1);
    }
    const notes = signals?.notes ?? 0;
    if (notes || shortlist.length || discussed.length) interested++;
    if (session.status !== "active") continue;
    const time = signals?.last ?? session.created_at;
    if (notes) followUps.push({ session, status: notes === 1 ? "1 customer note" : `${notes} customer notes`, priority: 0, time });
    else if (shortlist.length) followUps.push({ session, status: `${shortlist.length} shortlisted`, priority: 1, time });
    else if (discussed.length) followUps.push({ session, status: `${discussed.length} marked for discussion`, priority: 2, time });
    else if (signals?.reopened) followUps.push({ session, status: "Opened again", priority: 3, time });
    else if (!session.last_opened_at && now.getTime() - Date.parse(session.created_at) >= 2 * day) {
      followUps.push({ session, status: "Still unopened", priority: 4, time: session.created_at });
    }
  }

  return {
    started, viewed: viewed.size, interested,
    active: sessions.filter(session => session.status === "active").length,
    trend: buckets.map(bucket => ({ date: bucket.date, started: bucket.started, viewed: bucket.viewed.size })),
    popular: [...popular].sort(([idA, a], [idB, b]) => b - a || idA.localeCompare(idB)).slice(0, 5),
    followUps: followUps.sort((a, b) => a.priority - b.priority ||
      (a.priority === 4 ? Date.parse(a.time) - Date.parse(b.time) : Date.parse(b.time) - Date.parse(a.time))).slice(0, 5),
  };
}
