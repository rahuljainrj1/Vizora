import test from "node:test";
import assert from "node:assert/strict";
import { openWorkMetrics, pendingOrders, pendingRevisions } from "../lib/owner-metrics.ts";

const session = (id, extra = {}) => ({id, title: id, assigned_salesperson: "Meera", sale_version:0, status:"active", ...extra});
const quote = (session_id, status, extra = {}) => ({
  session_id, id: "q-" + session_id, revision: 1, status, amount:"1000.50", currency:"INR",
  shared_at:"2026-12-01T00:00:00Z", responded_at:"2026-12-02T00:00:00Z", ...extra,
});
const request = (session_id,created_at = "2026-01-01T12:00:00Z") => ({session_id,created_at});
function report(sessions, estimates, requests = []) {
  return openWorkMetrics(sessions, estimates, requests, pendingOrders(sessions, estimates), pendingRevisions(sessions, estimates));
}

test("waiting for a first quote requires a real request and survives a draft and date filters", () => {
  const sessions = ["draft","new","browse","sent"].map(id => session(id));
  const first = report(sessions,[quote("draft","draft"),quote("sent","shared")],
    [request("draft","2026-12-26"),request("new","2026-03-15"),request("draft"),request("sent")])[3];
  assert.equal(first.value,"2");
  assert.deepEqual(first.rows.map(row=>row.id),["draft","new"]);
  assert.equal(first.rows[0].href,"/sessions/draft/estimates/q-draft");
  assert.match(first.rows[1].href,/tab=estimates/);
  assert.match(first.rows[1].detail,/Meera/);
  assert.equal(report(sessions,[],null)[3].value,"—");
});

test("shared totals reflect the latest published revision once and keep currencies separate", () => {
  const sessions = ["a","b","c","d"].map(id => session(id));
  const shared = report(sessions,[
    quote("a","shared",{revision:2,amount:"2000.00"}),quote("a","expired"),
    quote("b","shared",{currency:"USD",shared_at:"2026-01-01"}),quote("b","draft",{revision:2}),
    quote("c","shared"),quote("d","draft"),
  ])[0];
  assert.equal(shared.value,"₹3,000.50 / $1,000.50");
  assert.equal(shared.rows[0].id,"b");
  assert.equal(shared.rows.length,3);
  const invalid = report(sessions,[quote("a","shared",{amount:null}),quote("b","shared")])[0];
  assert.equal(invalid.value,"—");
  assert.equal(invalid.rows.length,2);
});

test("accepted work and revisions stay separate and sold or archived sessions never count", () => {
  const sessions = [session("a"),session("b"),session("c",{sale:{result:"won"}}),session("d",{status:"archived"})];
  const metrics = report(sessions,[quote("a","accepted"),quote("b","changes_requested"),
    quote("b","draft",{id:"revision",revision:2,revised_from:"q-b"}),quote("c","accepted"),quote("d","shared")],
    [request("c"),request("d")]);
  assert.deepEqual(metrics.map(m => m.value),["0","₹1,000.50","1","0"]);
  assert.match(metrics[1].rows[0].href,/session=a&tab=overview/);
  assert.equal(metrics[2].rows[0].href,"/sessions/b/estimates/revision");
  assert.ok(report(sessions,[],[request("c"),request("d")]).every(metric => !metric.rows.length));
});
