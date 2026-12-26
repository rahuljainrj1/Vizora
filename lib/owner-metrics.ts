import type { InsightSession } from "./showroom-insights";

export type Quote = {
  id: string;
  session_id: string;
  revision: number;
  responded_at?: string | null;
  change_request?: string | null;
  revised_from?: string | null;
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
  const latest = latestQuotes(estimates);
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
  type Group = {name: string; sessions: InsightSession[]; overdue: (Row & {time: number})[]};
  const groups = new Map<string, Group>();
  const losses = new Map<string, Row[]>();
  for (const session of sessions) {
    const name = session.assigned_salesperson?.trim().replace(/\s+/g, " ") || "";
    const key = name.toLowerCase();
    const group: Group = groups.get(key) ?? {name: name || "Unassigned", sessions: [], overdue: []};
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
  const team = [...groups].map(([key, group]) => {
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
    return { key, name: group.name, value: sales.value, rate: rate.value, won: won.value, lost: lost.value,
      overdue: reminders ? overdue.length : null, rows: [...overdue, ...rate.rows] };
  }).filter(group => group.rows.length).sort((a,b) => (b.overdue ?? 0) - (a.overdue ?? 0) || b.rows.length - a.rows.length || a.name.localeCompare(b.name));
  const reasons = [...losses].map(([name, rows]) => ({name, rows})).sort((a,b) => b.rows.length - a.rows.length);
  return {team, reasons, totalLost: reasons.reduce((sum, item) => sum + item.rows.length, 0)};
}

function latestQuotes(estimates: Quote[]) {
  const latest = new Map<string, Quote>();
  for (const estimate of estimates) {
    if ((latest.get(estimate.session_id)?.revision ?? 0) < estimate.revision) latest.set(estimate.session_id, estimate);
  }
  return latest;
}

export function pendingOrders(sessions: InsightSession[], estimates: Quote[]) {
  const latest = latestQuotes(estimates);
  const totals = new Map<string, bigint>();
  const rows = sessions.flatMap(session => {
    const quote = latest.get(session.id);
    if (session.status !== "active" || session.sale || session.sale_version === undefined ||
        quote?.status !== "accepted" || !quote.responded_at || !Number.isFinite(Date.parse(quote.responded_at))) return [];
    const { amount, currency, revision } = quote;
    const valid = amount && /^\d{1,12}\.\d{2}$/.test(amount) && ["INR","USD","GBP","EUR"].includes(currency);
    const cents = valid ? BigInt(amount.replace(".", "")) : BigInt(0);
    if (valid) totals.set(currency, (totals.get(currency) ?? BigInt(0)) + cents);
    return [{
      id: session.id, title: session.title, customer_name: session.customer_name, sale_version: session.sale_version,
      assigned: session.assigned_salesperson, estimateId: quote.id, acceptedAt: quote.responded_at,
      label: valid ? money(cents, currency) : "Check total",
      accepted: valid ? {amount, currency, revision} : undefined,
    }];
  }).sort((a,b) => Date.parse(a.acceptedAt) - Date.parse(b.acceptedAt) || a.id.localeCompare(b.id));
  const value = rows.every(row => row.accepted) ? [...totals].map(([code,total]) => money(total, code)).join(" / ") : "";
  return {rows, value};
}

// Drafts keep the customer's request open. A newer published revision supersedes it.
export function pendingRevisions(sessions: InsightSession[], estimates: Quote[]) {
  const latest = latestQuotes(estimates);
  const published = latestQuotes(estimates.filter(q => q.status !== "draft"));
  const handledIds = new Set<string>();
  const active = new Set(sessions.filter(s => s.status === "active" && !s.sale).map(s => s.id));
  for (const quote of estimates) {
    if (active.has(quote.session_id) && quote.status === "changes_requested" &&
        published.get(quote.session_id)?.id !== quote.id) handledIds.add(quote.id);
  }
  const rows = sessions.flatMap(session => {
    const request = published.get(session.id);
    if (!active.has(session.id) || request?.status !== "changes_requested" ||
        !request.responded_at || !Number.isFinite(Date.parse(request.responded_at))) return [];
    handledIds.add(request.id);
    const current = latest.get(session.id);
    const draft = current?.status === "draft" && current.revision > request.revision ? current : null;
    return [{
      id: session.id, title: session.title, customer_name: session.customer_name,
      assigned: session.assigned_salesperson, estimateId: request.id, requestedAt: request.responded_at,
      note: request.change_request?.trim() || "Review the customer’s request",
      draftId: draft?.id, linked: draft?.revised_from === request.id, revision: request.revision,
    }];
  }).sort((a,b) => Date.parse(a.requestedAt) - Date.parse(b.requestedAt) || a.id.localeCompare(b.id));
  return { rows, handledIds };
}
