import test from "node:test";
import assert from "node:assert/strict";
import { ownerMetrics } from "../lib/owner-metrics.ts";
import { summarizeShowroom } from "../lib/showroom-insights.ts";

const sessions = ["a","b","c","d","e","f"].map(id => ({
  id, title: id, status: id === "f" ? "archived" : "active", created_at: "2026-12-20T09:00:00Z",
}));
const quote = (id, fields = {}) => ({
  id, session_id: id, revision: 1, version: 2, amount: "1000.10", currency: "INR", status: "draft", ...fields,
});

test("only latest active open estimates count, with currencies separate and current PDF versions", () => {
  const result = ownerMetrics(sessions, ["a", "d"], [
    quote("a", { revision: 2, status: "shared" }), quote("old", { session_id: "a" }),
    quote("b", { currency: "USD", status: "shared" }), quote("c", { amount: null }),
    quote("e", { status: "accepted" }), quote("f"),
  ], [{ estimate_id: "a", estimate_version: 1 }, { estimate_id: "b", estimate_version: 2 }], 30);
  assert.deepEqual(result.map(m => m.rows.map(row => row.id)), [["a","b"],["d"],["c"],["a"]]);
  assert.equal(result[0].value, "₹1,000.10 / $1,000.10");
  assert.equal(ownerMetrics(sessions, [], [quote("a", {currency:"?"})], [], 30), null);
});

test("notes do not hide a shortlist and removed products no longer count", () => {
  const events = ["product_shortlisted","note_added","product_shortlisted"].map((event_type,i) => ({
    event_type, id: String(i), session_id:"a", product_id:"oak", selected:i === 2 ? "false" : "true",
    created_at:"2026-12-24T09:00:00Z",
  }));
  const now = new Date("2026-12-26T09:00:00Z");
  assert.deepEqual(summarizeShowroom(sessions,events.slice(0,2),7,now).shortlisted, ["a"]);
  assert.deepEqual(summarizeShowroom(sessions,events,7,now).shortlisted, []);
});
