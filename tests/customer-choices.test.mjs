import test from "node:test";
import assert from "node:assert/strict";
import { choiceGroups, comparisonSummary } from "../lib/customer-choices.ts";
import { calculateEstimate, newEstimateLine, removalPreviews } from "../lib/estimates/calculation.ts";
import { randomUUID } from "node:crypto";

test("undecided includes saved products and leaves out excluded and alternative requests", () => {
  const products = ["a","b","c","d","e"].map(id => ({id}));
  assert.deepEqual(choiceGroups(products, {a:"confirmed",b:"alternative",c:"excluded",d:"undecided",old:"confirmed"}),
    {confirmed:["a"],pending:["d","e"],alternatives:["b"],excluded:["c"]});
});

test("comparison distinguishes missing data from a match", () => {
  const a = {material_type:" Oak ",finish_color:"Ivory"};
  const b = {material_type:"oak",finish_color:"White"};
  assert.equal(comparisonSummary([a,b]), "Different finish · Same material");
  assert.equal(comparisonSummary([a,b,{}]), "Different finish · Material and finish details incomplete");
});

const base = {currency:"INR", discountType:"percent", discountValue:"12.75", taxRate:"18", notes:"", assumptions:""};
const product = unitPrice => ({...newEstimateLine(randomUUID(), {id:randomUUID(),sku:"oak",variants:[]}), quantity:"1.75",unitPrice});
const lines = [product("150.0125"), product("300"), {...newEstimateLine(randomUUID(),null,"Delivery"),unitPrice:"20"}];
test("removing one product matches a full recalculation including charges and rounding", () => {
  for (const discountType of ["fixed","percent"]) {
    const pricing = {...base,discountType};
    const totals = calculateEstimate({pricing,lines});
    const before = structuredClone(totals);
    const previews = removalPreviews(pricing,totals);
    for (const index of [0,1]) {
      const expected = calculateEstimate({pricing,lines:lines.filter((_,i) => index !== i)});
      assert.equal(previews[index].total, expected.grandTotal);
      assert.equal(Math.round((Number(totals.grandTotal)-Number(expected.grandTotal))*100),Math.round(Number(previews[index].saving)*100));
    }
    assert.deepEqual(totals,before);
  }
});

test("no preview for empty, invalid or over-discounted remainder", () => {
  const pricing = {...base,discountType:"fixed",discountValue:"400"};
  assert.equal(removalPreviews(pricing,calculateEstimate({pricing,lines}))[1], null);
  assert.deepEqual(removalPreviews(base,calculateEstimate({pricing:base,lines:[lines[0]]})), [null]);
  assert.deepEqual(removalPreviews(base,calculateEstimate({pricing:base,lines:[product(""),lines[0]]})), [null,null]);
});
