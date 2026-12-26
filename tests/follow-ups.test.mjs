import test from "node:test";
import assert from "node:assert/strict";
import { reminderGroup, reminderPreset, reminderHref, localInput } from "../lib/follow-ups.ts";

test("the same reminder moves from upcoming to today to overdue at its due time", () => {
  const due = new Date(2027, 0, 1, 10, 0, 0).toISOString();
  assert.equal(reminderGroup(due, new Date(2026, 11, 31, 23, 59)), "Upcoming");
  assert.equal(reminderGroup(due, new Date(2027, 0, 1, 9, 59)), "Today");
  assert.equal(reminderGroup(due, new Date(due)), "Overdue");
  assert.equal(reminderGroup(due, new Date(2027, 0, 3)), "Overdue");
});

test("quick scheduling uses the local clock and handles year rollover", () => {
  const now = new Date(2026, 11, 31, 23, 15);
  assert.equal(reminderPreset("hour",now),"2027-01-01T00:15");
  assert.equal(reminderPreset("tomorrow",now),"2027-01-01T10:00");
  assert.equal(reminderPreset("week",now),"2027-01-07T10:00");
  assert.equal(localInput(now),"2026-12-31T23:15");
});

test("daylight saving changes preserve tomorrow's local 10 am", () => {
  const start = new Date(2027,2,13,20);
  assert.equal(reminderPreset("tomorrow", start), "2027-03-14T10:00");
  assert.equal(localInput(new Date(new Date(2027,2,14,10).toISOString())), "2027-03-14T10:00");
});

test("reminders route to the assigned session or exact estimate", () => {
  assert.equal(reminderHref({session_id:"a"}),"/sessions?status=all&session=a");
  assert.equal(reminderHref({session_id:"b",estimate_id:"q"}),"/sessions/b/estimates/q");
});
