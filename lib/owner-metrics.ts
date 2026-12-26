import type { InsightSession } from "./showroom-insights";

export type Quote = {
  id: string;
  session_id: string;
  revision: number;
  version: number;
  status: string;
  currency: string;
  amount: string | null;
};
export type ReadyPdf = { id: string; estimate_id: string; estimate_version: number };
type Row = { id: string; customer: string; detail: string; href: string; action: string };
export type OwnerMetric = { label: string; value: string; context: string; rows: Row[] };

function money(amount: bigint, currency: string) {
  const whole = amount / BigInt(100);
  const fraction = amount % BigInt(100);
  const formatted = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US",
    { style: "currency", currency, maximumFractionDigits: 0 }).format(whole);
  return fraction ? formatted + "." + String(fraction).padStart(2, "0") : formatted;
}

export function ownerMetrics(sessions: InsightSession[], shortlisted: string[], estimates: Quote[], documents: ReadyPdf[], days: number): OwnerMetric[] | null {
  const latest = new Map<string, Quote>();
  for (const estimate of estimates) {
    if ((latest.get(estimate.session_id)?.revision ?? 0) < estimate.revision) latest.set(estimate.session_id, estimate);
  }
  const ready = new Set(documents.map(pdf => pdf.estimate_id + ":" + pdf.estimate_version));
  const selected = new Set(shortlisted);
  const totals = new Map<string, bigint>();
  const sent: Row[] = [], unquoted: Row[] = [], unfinished: Row[] = [], missingPdf: Row[] = [];
  for (const session of sessions) {
    if (session.sale || session.status !== "active") continue;
    const { id, title, customer_name } = session;
    const customer = customer_name || title;
    const quote = latest.get(id);
    if (!quote) {
      if (selected.has(id)) unquoted.push({ id, customer, detail: customer_name ? title : "No estimate yet", action: "Review shortlist", href: "/sessions?status=all&session=" + id + "&tab=customer" });
      continue;
    }
    if (quote.status !== "draft" && quote.status !== "shared") continue;
    const href = "/sessions/" + id + "/estimates/" + quote.id;
    const detail = title + " · Rev " + quote.revision;
    if (quote.amount === null) {
      unfinished.push({ id, customer, detail, href, action: "Finish estimate" });
      continue;
    }
    if (!/^\d+\.\d{2}$/.test(quote.amount) || !["INR","USD","GBP","EUR"].includes(quote.currency)) return null;
    const cents = BigInt(quote.amount.replace(".", ""));

    const row = { id, customer, detail: detail + (quote.status === "draft" ? " · Draft · " : " · Shared · ") + money(cents, quote.currency), href, action: "Open estimate" };
    if (quote.status === "shared") {
      totals.set(quote.currency, (totals.get(quote.currency) ?? BigInt(0)) + cents);
      sent.push(row);
    }
    if (!ready.has(quote.id + ":" + quote.version)) missingPdf.push(row);
  }
  const value = [...totals].map(([code, total]) => money(total, code)).join(" / ");
  return [
    { label: "Shared estimate value", value: value || "0", context: sent.length ? sent.length + " awaiting a response" : "No shared estimates pending", rows: sent },
    { label: "Shortlists without estimates", value: String(unquoted.length), context: "Active sessions · Last " + days + " days", rows: unquoted },
    { label: "Incomplete estimates", value: String(unfinished.length), context: "Missing a total · Now", rows: unfinished },
    { label: "Estimates needing a PDF", value: String(missingPdf.length), context: "Priced, no current PDF · Now", rows: missingPdf },
  ];
}

export function salesMetrics(sessions: InsightSession[], start: Date, now: Date, days: number): OwnerMetric[] {
  const totals = new Map<string, bigint>();
  const reasons = new Map<string, number>();
  const won: Row[] = [], lost: Row[] = [], closed: Row[] = [];
  const recent = sessions.filter(s => s.sale && Date.parse(s.sale.closedAt) >= +start && Date.parse(s.sale.closedAt) <= +now)
    .sort((a,b) => Date.parse(b.sale!.closedAt) - Date.parse(a.sale!.closedAt));
  for (const session of recent) {
    const sale = session.sale!;
    let label: string;
    if (sale.result === "won") {
      const amount = BigInt(sale.amount.replace(".", ""));
      totals.set(sale.currency, (totals.get(sale.currency) ?? BigInt(0)) + amount);
      label = "Won · " + money(amount, sale.currency);
    } else {
      reasons.set(sale.reason, (reasons.get(sale.reason) ?? 0) + 1);
      label = "Lost · " + sale.reason;
    }
    const date = new Date(sale.closedAt).toLocaleDateString("en-IN", {day:"numeric",month:"short",timeZone:"UTC"});
    const row = { id: session.id, customer: session.customer_name || session.title,
      detail: [label, session.assigned_salesperson, date].filter(Boolean).join(" · "),
      action: "Review", href: "/sessions?status=all&session=" + session.id };
    closed.push(row);
    (sale.result === "won" ? won : lost).push(row);
  }
  const top = [...reasons].sort((a,b) => b[1] - a[1])[0];
  const value = [...totals].map(([code, total]) => money(total, code)).join(" / ");
  const period = "Last " + days + " days";
  return [
    { label: "Booked sales", value: value || "0", context: period + " · Order value", rows: won },
    { label: "Win rate", value: closed.length ? +(100 * won.length / closed.length).toFixed(1) + "%" : "—",
      context: closed.length ? won.length + " of " + closed.length + " closed sessions" : "No closed sessions", rows: closed },
    { label: "Won", value: String(won.length), context: period, rows: won },
    { label: "Lost", value: String(lost.length), context: top ? top[0] + " · " + top[1] + " of " + lost.length : period, rows: lost },
  ];
}

export function teamPerformance(sessions: InsightSession[], reminders: {session_id: string; due_at: string}[] | null,
  start: Date, now: Date, days: number) {
  const due = new Map(reminders?.map(r => [r.session_id, Date.parse(r.due_at)]));
  const groups = new Map<string, {name: string; sessions: InsightSession[]; overdue: (Row & {time: number})[]}>();
  const losses = new Map<string, Row[]>();
  for (const session of sessions) {
    const name = session.assigned_salesperson?.trim().replace(/\s+/g, " ") || "";
    const key = name.toLowerCase();
    const group = groups.get(key) ?? {name: name || "Unassigned", sessions: [] as InsightSession[], overdue: [] as (Row & {time: number})[]};
    groups.set(key, group);
    group.sessions.push(session);
    const time = due.get(session.id);
    if (!session.sale && session.status === "active" && time !== undefined && time <= +now) {
      const minutes = Math.floor((+now - time) / 60000);
      const age = minutes >= 1440 ? Math.floor(minutes / 1440) + "d" : minutes >= 60 ? Math.floor(minutes / 60) + "h" : minutes + "m";
      group.overdue.push({id: session.id, customer: session.customer_name || session.title, time,
        detail: minutes ? age + " overdue" : "Due now", action: "Follow up", href: "/sessions?status=all&session=" + session.id});
    }
  }
  const team = [...groups.values()].map(group => {
    const [sales, rate, won, lost] = salesMetrics(group.sessions, start, now, days);
    const byId = new Map(group.sessions.map(s => [s.id, s]));
    for (const row of lost.rows) {
      const sale = byId.get(row.id)?.sale;
      if (sale?.result !== "lost") continue;
      const rows = losses.get(sale.reason) ?? [];
      rows.push(row);
      losses.set(sale.reason, rows);
    }
    const overdue = group.overdue.sort((a,b) => a.time - b.time);
    return { name: group.name, value: sales.value, rate: rate.value, won: won.value, lost: lost.value,
      overdue: reminders ? overdue.length : null, rows: [...overdue, ...rate.rows] };
  }).filter(group => group.rows.length).sort((a,b) => (b.overdue ?? 0) - (a.overdue ?? 0) || b.rows.length - a.rows.length || a.name.localeCompare(b.name));
  const reasons = [...losses].map(([name, rows]) => ({name, rows})).sort((a,b) => b.rows.length - a.rows.length);
  return {team, reasons, totalLost: reasons.reduce((sum, item) => sum + item.rows.length, 0)};
}
