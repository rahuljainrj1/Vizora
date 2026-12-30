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

test("customer comparison exposes only visible quantities and ignores private run labels", async()=>{
  const {comparisonQuantities,plannedProducts}=await import("../lib/railing-plan.ts");
  const ref={...part,id:crypto.randomUUID(),basis:"Reference only"};
  const hidden={...part,id:crypto.randomUUID()};
  const input={...plan,parts:[part,ref,hidden],runs:runs.map(r=>({...r,label:"Internal note"}))};
  assert.deepEqual(comparisonQuantities(input,[part.id,ref.id]),{[part.id]:"30.1837 ft",[ref.id]:"Reference only"});
  assert.deepEqual(comparisonQuantities(null,[part.id]),{});
  assert.deepEqual(plannedProducts([part,ref,hidden],input),[part,hidden]);
});

test("room preview requires the measured runs to match room geometry",async()=>{
  const {roomRailStyle}=await import("../lib/railing-plan.ts");
  assert.deepEqual(roomRailStyle({...plan,mount:"Face mount"},plan),{style:4,mount:1});
  assert.deepEqual(roomRailStyle({...plan,system:"Glass with posts"},plan),{style:3,mount:null});
  for (const change of [{mount:"Wall mount"},{system:"Custom"},{location:"Indoor"},{runs:runs.slice(1)},
    ...[{length:"6"},{opening:"1"},{rise:"2"}].map(p=>({runs:[{...runs[0],...p},...runs.slice(1)]}))])
    assert.equal(roomRailStyle({...plan,...change},plan),null);
});

test("legacy session storage preserves measurements and finish through sales note edits",async()=>{
  const {amendedNote,storedPart,restorePlan,splitPlanNote}=await import("../lib/railing-plan.ts");
  const parts=[{...part,variant:crypto.randomUUID()},{...part,id:crypto.randomUUID(),basis:"Corners"}];
  const original={...plan,parts};
  const rows=parts.map(p=>({product_id:p.id,sales_note:amendedNote(storedPart(original,p),"Private\nnotes")}));
  assert.deepEqual(restorePlan(rows),original);
  assert.equal(splitPlanNote(rows[0].sales_note).text,"Private\nnotes");
  assert.equal(restorePlan([{...rows[0],product_id:crypto.randomUUID()}]),null);
  assert.equal(restorePlan([{product_id:part.id,sales_note:"ordinary note"}]),null);
  assert.throws(()=>amendedNote(rows[0].sales_note,"a".repeat(4000)));
  assert.throws(()=>amendedNote("",rows[0].sales_note));
});

import { projectedRun } from "../lib/railing-plan.ts";

test("a measured opening splits a sloped rail along its incline",()=>{
  const run={...blankRun(1),length:"3",rise:"4",opening:"1",offset:"2"};
  const {spans}=projectedRun(run,"m");
  assert.deepEqual(spans,[{x:0,y:0,dx:1.2,dy:1.6},{x:1.8,y:2.4,dx:1.2,dy:1.6}]);
  const check=offset=>planSchema.safeParse({...plan,runs:[{...run,offset}]}).success;
  assert.equal(check("4"),true);
  assert.equal(check("4.01"),false);
  assert.equal(check("-1"),false);
  assert.equal(projectedRun({...run,offset:"0"},"ft").spans.length,1);
  assert.equal(projectedRun({...run,offset:"4"},"mm").spans.length,1);
  assert.deepEqual(projectedRun({...run,offset:undefined},"m").spans,spans);
  assert.match(planNote({...plan,runs:[run]}),/starting at 2 m/);
});
