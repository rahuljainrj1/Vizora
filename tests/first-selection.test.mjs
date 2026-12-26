import test from "node:test";
import assert from "node:assert/strict";
import { firstSelection } from "../lib/onboarding/first-selection.ts";

const oak = { id: "oak", name: "Oak", sku: "CAB-101" };
const olive = { id: "olive", name: "Olive", sku: "CAB-102" };

test("a first selection never defaults to publishing existing inventory", () => {
  assert.deepEqual(firstSelection([], [oak, olive], {}).filter(item => item.checked), []);
  assert.deepEqual(firstSelection([], [], {}), []);
});

test("only current additions are selected and a refresh does not duplicate them", () => {
  assert.deepEqual(firstSelection([oak], [oak, olive], {}), [
    { ...oak, checked: true }, { ...olive, checked: false },
  ]);
});

test("an explicit checkbox choice overrides defaults when another sample is added", () => {
  assert.deepEqual(firstSelection([olive, oak], [oak], { oak: false }).filter(item => item.checked),
    [{ ...olive, checked: true }]);
  assert.equal(firstSelection([], [oak], { oak: true })[0].checked, true);
});
