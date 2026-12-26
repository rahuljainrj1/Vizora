import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeAmount } from "../lib/sale.ts";
import { salesMetrics, ownerMetrics } from "../lib/owner-metrics.ts";
import { summarizeShowroom, insightStart } from "../lib/showroom-insights.ts";

const now = new Date("2026-12-26T12:00:00Z");
const start = insightStart(7, now);
const row = (id, sale) => ({id, title:id, status:"active", created_at:"2026-11-01T00:00:00Z", sale});
const win = {result:"won", currency:"INR", amount:"100.01", closedAt:start.toISOString()};
const loss = {result:"lost", reason:"Price", closedAt:now.toISOString()};

test("order values preserve cents and reject free, malformed and excessive amounts", () => {
  assert.equal(normalizeAmount("00045.1"), "45.10");
  assert.equal(normalizeAmount("0.01"), "0.01");
  for (const input of ["0", "00.00","-2","2e3","3.111","9999999999999",""]) assert.equal(normalizeAmount(input), null);
});

test("win rate uses closed sessions, includes archived orders and separates currencies", () => {
  const sessions = [row("a",win), {...row("b", win), status:"archived"}, row("c",{...win,currency:"USD"}),
    row("d",loss), row("open",null), row("old",{...loss,closedAt:new Date(+start-1).toISOString()})];
  const [sales,rate,won,lost] = salesMetrics(sessions,start,now,7);
  assert.equal(sales.value,"₹200.02 / $100.01");
  assert.equal(rate.value,"75%");
  assert.equal(won.value,"3");
  assert.equal(lost.context,"Price · 1 of 1");
  assert.equal(rate.rows[0].href,"/sessions?status=all&session=d");
  assert.equal(salesMetrics([],start,now,7)[1].value,"—");
});

test("closed sales leave both the pipeline and the customer action queue", () => {
  const sessions = [row("a",loss),row("b",loss)];
  assert.ok(ownerMetrics(sessions,["a","b"],[],[],7).every(metric => !metric.rows.length));
  const report = summarizeShowroom(sessions,[{id:"1",session_id:"a",event_type:"estimate_requested",created_at:now.toISOString()}],7,now);
  assert.equal(report.active,0);
  assert.deepEqual(report.followUps,[]);
});

test("fresh quote requests after closing surface without reopening the deal", () => {
  const session = {...row("a",win),follow_up_handled_through:win.closedAt};
  const request = {id:"1",session_id:"a",event_type:"estimate_requested",created_at:now.toISOString()};
  assert.equal(summarizeShowroom([session],[request],7,now).followUps[0].status,"Estimate update after close");
  assert.equal(summarizeShowroom([{...session,follow_up_handled_through:request.created_at}],[request],7,now).followUps.length,0);
});
