import assert from "node:assert/strict";
import test from "node:test";
import { savedComparison } from "../lib/session/comparison.ts";

const products = ["oak","olive","walnut","ash"];
const change = (...compareIds) => ({event_type:"comparison_changed", metadata:{compareIds}});
const preview = (...compareIds) => ({event_type:"compare_opened", metadata:{compareIds}});

test("reloading keeps the latest explicit pair even after a different shortlist preview", () => {
  const events = [change("oak"), change("oak","walnut"), preview("olive","ash")];
  assert.deepEqual(savedComparison(events,products),["oak","walnut"]);
});
test("cleared comparisons stay empty across previews and reloads", () => {
  assert.deepEqual(savedComparison([change("oak"),change(),preview("oak","olive")], products),[]);
});
test("older sessions with only preview events retain their last comparison", () => {
  assert.deepEqual(savedComparison([preview("oak"), preview("walnut","ash")],products),["walnut","ash"]);
});
test("ignore unavailable products, duplicate IDs and malformed events", () => {
  assert.deepEqual(savedComparison([change("missing","ash","ash",null,"oak","olive","walnut"),
    {event_type:"comparison_changed", metadata:null}],products),["ash","oak","olive"]);
});
