import test from "node:test";
import assert from "node:assert/strict";
import { blankPlan, blankRun, totals, quantity, planSchema, measuredLine, planNote } from "../lib/railing-plan.ts";

const runs = ["4.8","2.2","2.2"].map((length,i)=>({...blankRun(i+1),length}));
const plan = {...blankPlan(),runs,ends:"2",corners:"2"};
const part = {id:crypto.randomUUID(),basis:"Running foot",count:"1",variant:""};

test("balcony counts each exposed run once and rounds only after summing",()=>{
  assert.equal(quantity(plan,part),"30.1837");
  assert.equal(quantity(plan,{...part,basis:"Running metre"}),"9.2");
  assert.equal(quantity(plan,{...part,basis:"Per run"}),"3");
  assert.equal(quantity(plan,{...part,basis:"Corners"}),"2");
  assert.equal(quantity(plan,{...part,basis:"Exposed ends"}),"2");
  assert.equal(quantity(plan,{...part,basis:"Manual count",count:"6"}),"6");
  assert.match(planNote(plan,part),/9.2 m/);
});
test("sloped runs deduct measured openings along the slope",()=>{
  const stairs = {...plan,unit:"ft",runs:[{...blankRun(1),length:"3",rise:"4",opening:"1"}]};
  assert.equal(totals(stairs).feet,4);
  assert.equal(totals({...stairs,unit:"mm",runs:[{...blankRun(1),length:"1000"}]}).metres,1);
});
test("invalid dimensions, duplicate parts and unentered counts cannot be saved",()=>{
  assert.ok(planSchema.safeParse({...plan,parts:[part]}).success);
  for(const bad of [{runs:[]},{runs:[{...runs[0],opening:"5"}]},{runs:[{...runs[0],rise:"-1"}]},
    {corners:"0",parts:[{...part,basis:"Corners"}]},{parts:[part,part]},{ends:"1.5"}])
    assert.equal(planSchema.safeParse({...plan,...bad}).success,false);
});
test("measured quantities never reuse a price in a different unit",()=>{
  const line={quantity:"1",unit:"Running foot",unitPrice:"875"};
  assert.equal(measuredLine(line,plan,part).quantity,"30.1837");
  assert.equal(measuredLine(line,plan,part).unitPrice,"875");
  assert.equal(measuredLine(line,plan,{...part,basis:"Running metre"}).unitPrice,"");
  assert.equal(measuredLine(line,plan,{...part,basis:"Reference only"}),line);
});
