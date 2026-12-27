import type { FollowUp, InsightSession } from "./showroom-insights";

export type ActionQuote = { id: string; session_id: string; revision: number; status: string };
export type SalesAction = {
  label: string;
  reason: string;
  tab: "overview" | "customer" | "estimates" | "activity";
  estimateId?: string;
  copyLink?: boolean;
  rank: number;
};

export function currentQuotes(rows: ActionQuote[]) {
  const latest = new Map<string, ActionQuote>();
  for (const row of rows) {
    if ((latest.get(row.session_id)?.revision ?? -1) < row.revision) latest.set(row.session_id, row);
  }
  return latest;
}

export function salesAction(session: InsightSession, signal?: FollowUp, quote?: ActionQuote): SalesAction | null {
  if (session.status !== "active") return null;
  if (session.sale) {
    if (!signal) return null;
    return signal.signal === "note"
      ? { label: "Read note", reason: signal.status, tab: "customer", rank: 2 }
      : { label: "Check update", reason: signal.status, tab: "estimates", rank: 2 };
  }
  if (signal?.signal === "note") return { label: "Read notes", reason: signal.status, tab: "customer", rank: 2 };
  if (signal?.signal === "pricing" && quote?.status !== "draft") {
    return { label: quote ? "Check request" : "Prepare estimate", reason: signal.status, tab: "estimates", rank: 2 };
  }
  if (quote?.status === "accepted" || (!quote && signal?.signal === "accepted")) {
    return { label: session.sale_version === undefined ? "View approval" : "Record outcome",
      reason: "Estimate accepted", tab: session.sale_version === undefined ? "estimates" : "overview", rank: 0 };
  }
  if (quote?.status === "changes_requested" || (!quote && signal?.signal === "revision")) {
    return { label: "Revise estimate", reason: "Changes requested", tab: "estimates",
      estimateId: quote?.id ?? signal?.estimateId, rank: 1 };
  }
  if (signal?.signal === "alternative") return { label: "Review options", reason: signal.status, tab: "customer", rank: 2 };
  if (quote?.status === "draft") {
    return { label: "Finish draft", reason: "Estimate in progress", tab: "estimates", estimateId: quote.id, rank: 3 };
  }
  if (signal?.signal === "confirmed") {
    return { label: quote ? "Check estimate" : "Prepare estimate", reason: signal.status,
      tab: "estimates", estimateId: quote?.id, rank: 3 };
  }
  if (signal?.signal === "choices" || signal?.signal === "discussion") {
    return { label: signal.signal === "discussion" ? "Review items" : "Review choices", reason: signal.status, tab: "customer", rank: 4 };
  }
  if (quote?.status === "shared") return { label: "Follow up", reason: "Estimate shared", tab: "overview", rank: 5 };
  if (quote?.status === "expired" || quote?.status === "rejected") {
    return { label: "Review estimate", reason: quote.status === "expired" ? "Estimate expired" : "Estimate declined",
      tab: "estimates", estimateId: quote.id, rank: 5 };
  }
  if (session.public_access !== "published") {
    return { label: "Review access", reason: session.public_access === "revoked" ? "Link revoked" : "Internal session",
      tab: "overview", rank: 7 };
  }
  if (signal?.signal === "revisit") return { label: "View activity", reason: signal.status, tab: "activity", rank: 5 };
  if (signal?.signal === "unopened") return { label: "Check delivery", reason: signal.status, tab: "overview", rank: 6 };
  if (session.follow_up_handled_through) return { label: "Plan follow-up", reason: "Last activity handled", tab: "overview", rank: 8 };
  return session.last_opened_at
    ? { label: "View activity", reason: "Link opened", tab: "activity", rank: 7 }
    : { label: "Copy link", copyLink: true, reason: "No opens yet", tab: "overview", rank: 7 };
}

export function actionHref(id: string, action: Pick<SalesAction, "tab" | "estimateId">) {
  return action.estimateId
    ? `/sessions/${id}/estimates/${action.estimateId}`
    : `/sessions?status=all&session=${id}&tab=${action.tab}`;
}

export function withReminder(action: SalesAction | null | undefined, dueAt: string | undefined, now: Date): SalesAction | null {
  if (!action || !dueAt || action.rank <= 2) return action ?? null;
  if (Date.parse(dueAt) <= now.getTime()) {
    return { label: "Follow up now", reason: "Overdue", tab: "overview", rank: 2 };
  }
  if (action.rank < 5) return action;
  return { label: "View reminder", reason: "Follow-up scheduled", tab: "overview", rank: 8 };
}
