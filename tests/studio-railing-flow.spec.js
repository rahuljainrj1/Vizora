import { test, expect } from "@playwright/test";
import { provisionVendor } from "../lib/supabase/auth";
import { getSupabaseAdmin } from "../lib/supabase/server";
import { saveSetup, setupAction } from "../lib/onboarding/server";
import { startingProject } from "../components/design-studio/v2/starters";
import { catalog, decode } from "../components/design-studio/v2/catalog";
import { bindSpace, replaceRailing } from "../components/design-studio/v2/space-scene";
import { buildPhotoKitchen } from "../lib/kitchen-rendering/geometry";
import { runFor } from "../lib/kitchen-rendering/footprint";
import { blankPlan, blankRun, roomRailStyle } from "../lib/railing-plan";

test("new railing owner can finish setup and reopen a measured glass balcony", async () => {
  // Use real service calls against an isolated in-memory PostgREST fixture.
  const previous = { ...process.env };
  const fetchBefore = globalThis.fetch;
  const vendor = { id: crypto.randomUUID(), brand_color: "#123456" };
  const owner = { id: crypto.randomUUID(), email: "owner@example.invalid",
    email_confirmed_at: new Date().toISOString(), user_metadata: { business_name: "QA Railings" } };
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.invalid";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-only";
    globalThis.fetch = async (url, init) => {
      const { origin, pathname, searchParams } = new URL(url);
      expect(origin).toBe("https://fixture.invalid");
      if (pathname === "/rest/v1/workspace_invitations" && init.method === "GET") return Response.json([]);
      expect(pathname).toBe("/rest/v1/vendors");
      if (init.method === "PATCH") {
        expect(searchParams.get("id")).toBe("eq." + vendor.id);
        expect(searchParams.get("onboarding->>revision")).toBe("eq." + vendor.onboarding.revision);
      } else expect(init.method).toBe("POST");
      Object.assign(vendor, JSON.parse(init.body));
      return Response.json([{ id: vendor.id }]);
    };
    expect(await provisionVendor(owner)).toBe(true);
    expect(vendor.owner_user_id).toBe(owner.id);
    const client = getSupabaseAdmin();
    const apply = action => saveSetup({ vendor, client, onboarding: vendor.onboarding }, setupAction.parse(action));
    await expect(apply({ action: "finish" })).rejects.toThrow(/profile/);
    await apply({ action: "profile", profile: { businessName: "QA Railings", businessCategory: "Railing" } });
    expect(vendor.business_category).toBe("Railing");
    const setup = await apply({ action: "finish" });
    expect(setup.status).toBe("completed");
    expect(setup.startingSpace).toBe("Balcony");
  } finally {
    globalThis.fetch = fetchBefore;
    for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
  const project = startingProject(vendor.onboarding.startingSpace);
  const { space } = project;
  const runs = space.edges.map((edge, i) => ({ ...blankRun(i+1), label: edge,
    length: String(+runFor(space.room, edge).length.toFixed(4)) }));
  const original = { ...blankPlan(), runs };
  const plan = { ...original, system: "Glass with base profile", mount: "Top mount" };
  const spec = roomRailStyle(plan, original);
  expect(spec).toEqual({ style: 4, mount: 0 });
  expect(roomRailStyle({ ...plan, runs: runs.map((r,i)=>i ? r : {...r, opening:"0.5"}) }, original)).toBeNull();
  const products = catalog(space);
  const rails = products.filter(p => p.id.startsWith("rail"));
  expect(rails.length).toBeGreaterThan(0);
  expect(rails).toHaveLength(runs.length);
  products.forEach((product,i) => {
    if (!product.id.startsWith("rail")) return;
    project.items[i][0] = spec.style;
    project.items[i][3] = spec.mount;
  });
  const restored = decode(JSON.stringify(project));
  expect(restored).toEqual(project);
  const model = buildPhotoKitchen(restored.space.room, true);
  const {nodes,picks} = bindSpace(model,restored.space);
  products.forEach(({id},i) => {
    if (!id.startsWith("rail")) return;
    const node = nodes.get(id);
    replaceRailing(model.root,restored.space.room,node,picks,id,restored.items[i]);
    expect(node.meshes.length).toBeGreaterThan(0);
    for (const mesh of node.meshes) {
      mesh.geometry.computeBoundingSphere();
      expect(mesh.geometry.boundingSphere.radius).toBeGreaterThan(0);
    }
  });
});

import { designReview, lastApproval, approvalAction } from "../lib/session/design-approval";

test("approval binds the session, plan, products and finishes without publishing rates", () => {
  const id = crypto.randomUUID();
  const variant = crypto.randomUUID();
  const product = { id, name: "Base", sku: "CBP-03", finish_color: null };
  const option = { id: variant, product_id: id, label: "Dark Color INR 1500 RFT" };
  const plan = { ...blankPlan(), runs: [{ ...blankRun(1), length: "4" }],
    parts: [{ id, basis: "Running foot", count: "1", variant }] };
  const review = (change = {}, finish = option, session = "one") =>
    designReview({ ...plan, ...change }, [product], [finish], session);
  const design = review();
  expect(design.lines[0].finish).toBe("Dark Color");
  expect(JSON.stringify(design)).not.toContain("1500");
  const gapAt = offset => review({runs:[{...plan.runs[0],opening:"1",offset}]});
  expect(gapAt("0").version).not.toBe(gapAt("2").version);
  expect(gapAt("0").lines).toEqual(gapAt("2").lines);
  expect(review({mount:"Face mount"}).version).not.toBe(design.version);
  expect(review({}, {...option,label:"Wood"}).version).not.toBe(design.version);
  expect(review({}, option, "two").version).not.toBe(design.version);
  expect(review({}, {...option,product_id:crypto.randomUUID()})).toBeUndefined();
  expect(designReview(plan, [], [], "one")).toBeUndefined();
  const bundle = {design, canRequestEstimate:true, selectionVersion:4,
    decisionsByProduct:{[id]:"confirmed"}, shortlistedProductIds:[id]};
  expect(approvalAction(bundle,design.version,4)).toBe("approve");
  expect(approvalAction(bundle,design.version,3)).toBe("stale");
  expect(approvalAction(bundle,"different",4)).toBe("stale");
  for (const change of [{canRequestEstimate:false},{design:undefined},{shortlistedProductIds:[]},
    {decisionsByProduct:{[id]:"undecided"}}]) {
    expect(approvalAction({...bundle,...change},design.version,4)).toBe("stale");
  }
  expect(approvalAction({...bundle,designApproval:design},design.version,3)).toBe("saved");
});

test("approval survives discussion but cannot return after reconfirming a changed choice", () => {
  const approval = {version:"v1",at:new Date().toISOString()};
  const events = [{event_type:"product_decision",metadata:{decision:"confirmed",designApproval:approval}},
    {event_type:"note_added"}, {event_type:"comparison_changed"}];
  expect(lastApproval(events)).toEqual(approval);
  events.push({event_type:"product_shortlisted",metadata:{selected:false}});
  expect(lastApproval(events)).toBeUndefined();
  events.push({event_type:"product_decision",metadata:{decision:"confirmed"}});
  expect(lastApproval(events)).toBeUndefined();
});

import { orderedRailEdges } from "../lib/kitchen-rendering/footprint";
import { connectedRuns, planSchema, totals } from "../lib/railing-plan";
import { railAppearance } from "../lib/rail-appearance";
test("studio balconies form a continuous perimeter, preserving offsets and rising joins",()=>{
  const space=startingProject("Balcony").space;
  const runs=orderedRailEdges(space.room,space.edges).map((r,i)=>({...blankRun(i+1),...r}));
  expect(runs.map(r=>r.label)).toEqual(["Left","Front","Right"]);
  expect(runs.slice(1).map(r=>r.turn)).toEqual(["90","90"]);
  runs[0].rise="0.5";
  runs[0].opening="0.4";
  runs[0].offset="0.2";
  const plan=planSchema.parse({...blankPlan(),runs,heightMm:"1150",frameMm:"48",glassMm:"14",bayMm:"950"});
  const models=connectedRuns(plan);
  expect(models[1].y).toBe(0.5);
  expect(models[2].x).toBeCloseTo(2.2);
  expect(models[2].z).toBeCloseTo(-4.8);
  expect(models[0].spans).toHaveLength(2);
  expect(totals(plan).metres).toBeCloseTo(Math.hypot(2.2,0.5)+4.8+2.2-0.4);
  expect(connectedRuns({...plan,runs:[runs[0],{...runs[1],turn:undefined}]})).toEqual([]);
  expect(planSchema.safeParse({...plan,heightMm:"0"}).success).toBe(false);
  expect(planSchema.safeParse({...plan,runs:[runs[0],{...runs[1],turn:"180"}]}).success).toBe(false);
});
test("appearance uses selected handrail and channel finishes independently",()=>{
  const visual=railAppearance([{sku:"CHR-8 Oval",name:"CHR-8 Oval",basis:"Running foot",finish:"Dark Color",swatch:"#152535"},
    {sku:"CBP-03",name:"Continuous Profile",basis:"Running foot",finish:"Wood Color"}]);
  expect(visual.hand).toBe("#152535");
  expect(visual.base).toBe("#986341");
  expect(visual.oval).toBe(true);
});
