import test from "node:test";
import assert from "node:assert/strict";
import { salesAction, actionHref, currentQuotes, withReminder } from "../lib/sales-action.ts";
import { sessionActivity } from "../lib/showroom-insights.ts";

const now = new Date("2026-12-26T12:00:00Z");
const start = "2026-12-26T09:00:00Z";
const later = "2026-12-26T10:00:00Z";
const session = { id: "s", status: "active", public_access: "published", sale_version: 0, created_at: start };
const event = (event_type, extra = {}) => ({ id: event_type, event_type, product_id: "a", created_at: start, ...extra });
const quote = (status, revision = 1) => ({ status, revision, id: "q" + revision, session_id: "s" });
function next(events = [], estimate, extra) {
  const row = { ...session, ...extra };
  return salesAction(row, sessionActivity(row, events, false, +now).followUps[0], estimate);
}

test("link actions distinguish new, unopened, opened and restricted sessions", () => {
  assert.equal(next().copyLink, true);
  assert.equal(next([], null, { created_at: "2026-12-20" }).label, "Check delivery");
  assert.equal(next([], null, { last_opened_at: later }).tab, "activity");
  for (const public_access of ["internal", "revoked"]) {
    assert.equal(next([], null, { public_access }).label, "Review access");
  }
  assert.equal(next([event("note_added")], null, { follow_up_handled_through: later }).label, "Plan follow-up");
});

test("confirmation leads to pricing, alternatives to selections, removal clears interest", () => {
  const confirmed = event("product_decision", { decision: "confirmed" });
  assert.equal(next([confirmed, { ...confirmed, product_id: "b" }]).label, "Prepare estimate");
  assert.equal(next([confirmed, event("product_decision", { decision: "alternative", product_id: "b" })]).tab, "customer");
  assert.equal(next([confirmed, event("product_shortlisted", { selected: "false", created_at: later })], null,
    { last_opened_at: start }).label, "View activity");
});

test("revision and draft actions open the right worksheet even with unordered quotes", () => {
  const change = quote("changes_requested");
  assert.equal(actionHref("s", next([], change)), "/sessions/s/estimates/q1");
  const latest = currentQuotes([quote("draft", 2), change]).get("s");
  const action = next([event("estimate_changes_requested")], latest);
  assert.equal(action.label, "Finish draft");
  assert.equal(actionHref("s", action), "/sessions/s/estimates/q2");
});

test("approval needs a human outcome and newer requests remain visible", () => {
  const accepted = quote("accepted");
  const approval = event("estimate_accepted");
  assert.equal(next([approval], accepted).label, "Record outcome");
  assert.equal(next([approval, event("note_added", { created_at: later })], accepted).tab, "customer");
  assert.equal(next([approval, event("estimate_requested", { created_at: later })], accepted).label, "Check request");
  const sale = { closedAt: start };
  assert.equal(next([approval], accepted, { sale }), null);
  assert.equal(next([event("note_added", { created_at: later })], accepted, { sale }).tab, "customer");
  assert.equal(next([approval], accepted, { status: "archived" }), null);
});

test("reminders promote routine work and preserve urgent customer requests", () => {
  assert.equal(withReminder(next(), start, now).label, "Follow up now");
  assert.equal(withReminder(next(), "2026-12-27", now).label, "View reminder");
  const request = next([event("estimate_requested")]);
  assert.equal(withReminder(request, start, now), request);
  assert.equal(withReminder(null, start, now), null);
});
