import { test } from "node:test";
import assert from "node:assert/strict";
import { pendingOrders } from "../lib/owner-metrics.ts";

const session = id => ({id, title:id, status:"active", sale_version:0, follow_up_handled_through:"2026-12-26T12:00:00Z"});
const quote = id => ({id:"quote-"+id,session_id:id,revision:1,status:"accepted",responded_at:"2026-01-02T00:00:00Z",amount:"100.01",currency:"INR"});

test("accepted estimates persist beyond activity windows and acknowledgements, oldest first", () => {
  const report = pendingOrders(["a","b","c"].map(session),[quote("a"),{...quote("b"),responded_at:"2025-06-01T00:00:00Z"}, {...quote("c"),currency:"USD"}]);
  assert.deepEqual(report.rows.map(r=>r.id),["b","a","c"]);
  assert.equal(report.value,"₹200.02 / $100.01");
  assert.deepEqual(report.rows[0].accepted,{amount:"100.01",currency:"INR",revision:1});
});
test("only the latest revision of an open, outcome-enabled session qualifies", () => {
  const sessions = [session("a"),session("b"),{...session("c"),sale:{result:"won"}},{...session("d"),sale:{result:"lost"}},
    {...session("e"),status:"archived"},{...session("f"),sale_version:undefined}];
  const estimates = [{...quote("a"),revision:2,status:"draft"},...sessions.map(s=>quote(s.id)),{...quote("b"),id:"new",revision:3}];
  const report = pendingOrders(sessions,estimates);
  assert.deepEqual(report.rows.map(r=>r.estimateId),["new"]);
  assert.equal(report.value,"₹100.01");
});
test("incomplete pricing keeps the task visible and suppresses partial totals", () => {
  const report = pendingOrders(["a","b"].map(session),[quote("a"),{...quote("b"),amount:null}]);
  assert.equal(report.value,"");
  assert.equal(report.rows[1].label,"Check total");
  assert.equal(report.rows[1].accepted,undefined);
});
