import { z } from "zod";

const count = z.number().int().nonnegative();
const visits = z.object({ eligible: count, captured: count }).strict()
  .refine(v => v.captured <= v.eligible, "Captured visits cannot exceed eligible visits");
const staff = z.array(z.string().regex(/^S[1-9]\d*$/)).refine(ids => new Set(ids).size === ids.length);
const offer = z.object({
  monthly: z.number().positive(), currency: z.enum(["INR","USD","GBP","EUR"]),
  response: z.enum(["pending","declined","undecided","agreed","paid"]),
}).strict();
const entry = z.object({
  vendorId: z.uuid().nullable(), consent: z.boolean(), start: z.iso.datetime({offset:true}).nullable(),
  excludedSessions: z.array(z.uuid()),
  firstShareMinutes: z.number().nonnegative().nullable(),
  visits: z.array(visits.nullable()).length(30),
  activeStaff: z.array(staff.nullable()).length(4),
  offer: offer.nullable(),
}).strict().refine(row => !row.consent || (row.vendorId && row.start), "Enrollment needs both workspace and start time");
export const pilotSchema = z.array(entry).length(5).refine(rows => {
  const ids = rows.flatMap(row => row.vendorId ? [row.vendorId.toLowerCase()] : []);
  return new Set(ids).size === ids.length;
}, "Duplicate workspace");

export function blankPilot() {
  return Array.from({length:5}, () => ({
    vendorId:null, consent:false, start:null, excludedSessions:[], firstShareMinutes:null,
    visits:Array(30).fill(null), activeStaff:Array(4).fill(null), offer:null,
  }));
}

const day = 86400000;
export function windowFor(row, now) {
  const start = Date.parse(row.start);
  const end = Math.min(+now, start + 30 * day);
  return {start, end, days: Math.max(0, Math.floor((end - start) / day))};
}

export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b) => a-b);
  return (sorted[Math.floor((sorted.length-1)/2)] + sorted[Math.floor(sorted.length/2)]) / 2;
}

export function measure(row, data, now) {
  const {start, end, days} = windowFor(row, now);
  if (!row.consent || !(start < end)) throw new Error("No active pilot window");
  const inside = time => time >= start && time < end;
  const excluded = new Set(row.excludedSessions.map(id => id.toLowerCase()));
  const cohort = new Map(data.sessions.filter(s => !excluded.has(s.id.toLowerCase()) && inside(Date.parse(s.created_at)))
    .map(s => [s.id, Date.parse(s.created_at)]));
  const opened = new Set(), decisions = new Set(), selected = new Map(), quoted = new Map();
  for (const event of data.events) {
    const id = event.session_id;
    const time = Date.parse(event.created_at);
    if (!cohort.has(id) || !inside(time) || time < cohort.get(id)) continue;
    if (event.event_type === "session_opened") opened.add(id);
    if (event.event_type === "product_decision") decisions.add(id);
    if (event.event_type === "product_shortlisted" && String(event.selected) === "true") {
      selected.set(id, Math.min(time, selected.get(id) ?? Infinity));
    }
  }
  for (const quote of data.estimates) {
    const id = quote.session_id, time = Date.parse(quote.shared_at);
    if (inside(time) && selected.has(id) && time >= selected.get(id)) {
      quoted.set(id, Math.min(time, quoted.get(id) ?? Infinity));
    }
  }
  const hours = [...quoted].map(([id,time]) => (time - selected.get(id))/3600000);
  let done = 0, due = 0;
  for (const reminder of data.reminders) {
    if (!cohort.has(reminder.session_id) || !inside(Date.parse(reminder.due_at))) continue;
    const closed = Date.parse(reminder.closed_at);
    const completed = closed < end && reminder.outcome === "done";
    if (closed < end && !completed && closed < Date.parse(reminder.due_at)) continue;
    due++;
    if (completed) done++;
  }
  const logs = row.visits.slice(0, days).filter(Boolean);
  const weeks = row.activeStaff.map((ids,i) => days >= 7*(i+1) ? ids : null);
  const retained = weeks.map(ids => ids && weeks[0] ? ids.filter(id => weeks[0].includes(id)).length : null);
  return {
    days, sessions:cohort.size, opened:opened.size, decided:[...opened].filter(id => decisions.has(id)).length,
    firstShareMinutes:row.firstShareMinutes, logged:logs.length,
    eligible:logs.reduce((n,v) => n+v.eligible,0), captured:logs.reduce((n,v) => n+v.captured,0),
    selected:selected.size, quoted:quoted.size, hours, done, due,
    staff:weeks.map(ids => ids?.length ?? null), retained, offer:row.offer,
  };
}
