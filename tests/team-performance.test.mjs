import { test } from "node:test";
import assert from "node:assert/strict";
import { teamPerformance } from "../lib/owner-metrics.ts";
import { insightStart } from "../lib/showroom-insights.ts";

const now = new Date("2026-12-26T12:00:00Z");
const start = insightStart(7, now);
const win = { result:"won", currency:"INR", amount:"40.99", closedAt:start.toISOString() };
const lost = { result:"lost", reason:"Price", closedAt:now.toISOString() };
const session = (id, assigned_salesperson, sale, status="active") => ({id, title:id, assigned_salesperson, sale, status});
const due = (session_id, minutes) => ({session_id, due_at:new Date(+now - minutes * 60000).toISOString()});
const report = (sessions, reminders=[]) => teamPerformance(sessions,reminders,start,now,7);

test("sales by current assignee use closed deals only and preserve currencies", () => {
  const {team} = report([session("a"," Ari ",win,"archived"), session("b","ARI",{...win,currency:"USD"}),
    session("c","Ari",lost),session("d","Ari",null),session("e","Lee",{...lost,closedAt:new Date(+start-1).toISOString()})]);
  assert.equal(team.length,1);
  assert.equal(team[0].rate,"66.7%");
  assert.equal(team[0].value,"₹40.99 / $40.99");
  assert.equal(team[0].rows.length,3);
});
test("overdue work comes first, oldest first, excluding future, closed and archived sessions", () => {
  const {team} = report([session("a","Ari",win),session("b",null,null),session("c",null,null),
    session("d","Lee",null,"archived"),session("e","Lee",null)], [due("a",10),due("b",0),due("c",20000),due("d",12),due("e",-10)]);
  assert.equal(team.length,2);
  assert.equal(team[0].name,"Unassigned");
  assert.equal(team[0].rate,"—");
  assert.deepEqual(team[0].rows.map(r=>r.id),["c","b"]);
  assert.equal(team[1].overdue,0);
});
test("loss breakdown links each customer once even if reminders cannot load", () => {
  const result = report([session("a","Ari",lost),session("b",null,lost),session("c","Sam",{...lost,reason:"Other"})],null);
  assert.equal(result.totalLost,3);
  assert.equal(result.reasons[0].name,"Price");
  assert.deepEqual(result.reasons[0].rows.map(r=>r.href),["/sessions?status=all&session=a","/sessions?status=all&session=b"]);
  assert.ok(result.team.every(p=>p.overdue===null));
});
