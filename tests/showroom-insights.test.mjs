import test from "node:test";
import assert from "node:assert/strict";
import { summarizeShowroom } from "../lib/showroom-insights.ts";
import { ownerMetrics } from "../lib/owner-metrics.ts";

const now = new Date("2026-12-26T12:00:00Z");
const recent = "2026-12-25T09:00:00Z";
const old = "2026-01-01T00:00:00Z";
const session = (id, created_at = recent) => ({
  id, title: id, created_at, status: "active", public_access: "published", last_opened_at: null,
});
const event = (session_id, event_type, extra = {}) => ({
  session_id, event_type, created_at: "2026-12-26T09:00:00Z", id: event_type, product_id: "oak", ...extra,
});

test("activity includes return visits but both funnel steps use only new, opened sessions", () => {
  for (const days of [7, 30, 90]) {
    const sessions = [session("a"), session("b",old), session("c",old)];
    const events = sessions.flatMap(({id}) => [event(id,"session_opened"),event(id,"note_added")]);
    const r = summarizeShowroom(sessions, [...events, ...events], days, now);
    assert.deepEqual([r.started,r.viewed,r.newlyViewed,r.newlyInterested],[1,3,1,1]);
    const missing = summarizeShowroom(sessions, [event("a","note_added")],days,now);
    assert.equal(missing.newlyInterested,0);
    assert.equal(missing.interested,1);
  }
});

test("future activity and unknown sessions do not leak into partial trend buckets", () => {
  const future = "2026-12-27T12:00:00Z";
  const r = summarizeShowroom([session("a"),session("b",future)],[
    event("a","session_opened",{created_at:future}),event("x","session_opened"),
  ],90,now);
  assert.equal(r.started,1);
  assert.equal(r.viewed,0);
});

test("a decision on an older selection updates the queue, removal clears it, exclusions are not demand", () => {
  const sessions = [session("a",old)];
  const confirmed = event("a","product_decision",{decision:"confirmed",selection_version:2});
  const excluded = event("a","product_decision",{decision:"excluded",selection_version:3});
  const removed = event("a","product_shortlisted",{selected:"false",selection_version:4});
  const summarize = events => summarizeShowroom(sessions,events,7,now);
  assert.equal(summarize([confirmed]).followUps[0].status,"Product confirmed");
  const result = summarize([excluded,confirmed]);
  assert.deepEqual(result.shortlisted,[]);
  assert.deepEqual(result.popular,[]);
  assert.equal(result.interested,0);
  assert.equal(result.followUps[0].status,"Product excluded");
  assert.deepEqual(summarize([removed,confirmed]).followUps,[]);
});

test("team completion suppresses old work only and preserves reporting", () => {
  const through = "2026-12-26T09:00:00.000011+00:00";
  const sessions = [{...session("a"),follow_up_handled_through:through}];
  const events = [event("a","note_added",{created_at:through}),event("a","product_shortlisted",{selected:"true"})];
  const r = summarizeShowroom(sessions,events,30,now);
  assert.deepEqual(r.followUps,[]);
  assert.deepEqual(r.shortlisted,["a"]);
  assert.equal(r.interested,1);
  const next = event("a","product_decision",{decision:"alternative",created_at:"2026-12-26T09:00:00.000012+00:00"});
  assert.equal(summarizeShowroom(sessions,[next,...events],30,now).followUps[0].status,"Alternative requested");
});

test("unopened work stays cleared until another customer signal", () => {
  const a = session("a",old);
  assert.equal(summarizeShowroom([a],[],7,now).followUps.length,1);
  a.follow_up_handled_through = old;
  assert.equal(summarizeShowroom([a],[],7,now).followUps.length,0);
  assert.equal(summarizeShowroom([a],[event("a","revisit")],7,now).followUps[0].priority,3);
});

test("priced drafts never contribute to sent value, even with a PDF", () => {
  const draft = { id:"q",session_id:"a",status:"draft",revision:1,version:1,currency:"INR",amount:"999.99" };
  const metrics = ownerMetrics([session("a")],[],[draft],[{estimate_id:"q",estimate_version:1}],30);
  assert.equal(metrics[0].rows.length,0);
  assert.equal(metrics[0].value,"0");
});

test("estimate requests outrank notes, clear for the team, and return after an update", () => {
  const a = session("a");
  const events = [event("a","note_added"),event("b","note_added"),event("a","estimate_requested")];
  const report = () => summarizeShowroom([a,session("b")],events,30,now);
  assert.equal(report().followUps[0].status,"Estimate requested");
  assert.equal(report().followUps[0].session.id,"a");
  a.follow_up_handled_through = events[2].created_at;
  assert.deepEqual(report().followUps.map(row=>row.session.id),["b"]);
  events.push(event("a","estimate_requested",{created_at:"2026-12-26T10:00:00Z"}));
  assert.equal(report().followUps[0].status,"Estimate requested");
});

test("a quote response supersedes a request and routes staff to the exact revision", () => {
  for (const [eventType, status] of [["estimate_accepted","Estimate accepted"],["estimate_changes_requested","Changes requested"]]) {
    const a = session("a");
    const events = [
      event("a",eventType,{estimateId:"q",created_at:"2026-12-26T11:00:00Z"}),
      event("a","estimate_requested",{selection_version:4}),
      event("a","note_added"),
    ];
    const result = summarizeShowroom([a],events,7,now);
    assert.equal(result.followUps.length,1);
    assert.equal(result.followUps[0].status,status);
    assert.equal(result.followUps[0].estimateId,"q");
    a.follow_up_handled_through = events[0].created_at;
    assert.deepEqual(summarizeShowroom([a],events,7,now).followUps,[]);
  }
});
