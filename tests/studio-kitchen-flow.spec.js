import {expect,test} from "@playwright/test";
import {sampleDesigns} from "../components/design-studio/designs";
import {kitchenViews, kitchenAmount,linkedIds} from "../lib/kitchen-plan";
import {snapshotWithPreviews,kitchenNotes,readKitchen} from "../lib/session/kitchen-snapshot";
import {designReview,fullyConfirmed} from "../lib/session/design-approval";
import {sessionCreateSchema} from "../lib/schemas/session";
import {amendedNote,splitPlanNote} from "../lib/railing-plan";
import {savedComparison} from "../lib/session/comparison";

const ids=[crypto.randomUUID(),crypto.randomUUID()];
const products=ids.map((id,i)=>({id,name:["Oak","Marble"][i],sku:"QA"+i}));
const view={...sampleDesigns[0],catalogue:{cabinet:{productId:ids[0],materialId:crypto.randomUUID(),snapshot:{brand:"private"}}}};
const plan={views:kitchenViews({...view,options:[view,sampleDesigns[1]]}),installation:true,
  parts:[{id:ids[0],role:"Cabinet",quantity:"6",unit:"Each"},
    {id:ids[1],role:"Worktop",quantity:"3.5",depth:"0.6",unit:"Square metre"}]};
test("kitchen handoff preserves alternatives, measured area and product membership",()=>{
  expect(plan.views).toHaveLength(2);
  expect(linkedIds(plan.views)).toEqual([ids[0]]);
  expect(kitchenAmount(plan.parts[1])).toEqual("2.1");
  expect(sessionCreateSchema.safeParse({title:"QA",kitchenPlan:plan,productIds:ids}).success).toBe(true);
  expect(sessionCreateSchema.safeParse({title:"QA",kitchenPlan:plan,productIds:ids.slice(1)}).success).toBe(false);
  const stored=kitchenNotes(plan,ids);
  const rows=ids.map(id=>({product_id:id,sales_note:amendedNote(stored.get(id),"Staff note")}));
  expect(splitPlanNote(rows[0].sales_note).text).toBe("Staff note");
  expect(readKitchen(rows.reverse())).toEqual(plan);
  expect(readKitchen(rows.slice(1))).toBeUndefined();
});
test("kitchen approval requires every component and binds layout without private catalogue metadata",()=>{
  const review=designReview(plan,products,[],"session");
  expect(JSON.stringify(review)).not.toContain("private");
  const confirmed=Object.fromEntries(ids.map(id=>[id,"confirmed"]));
  expect(fullyConfirmed(review,confirmed,ids)).toBe(true);
  expect(fullyConfirmed(review,confirmed,ids.slice(1))).toBe(false);
  expect(designReview({...plan,views:plan.views.slice().reverse()},products,[],"session").version).not.toBe(review.version);
});
test("legacy comparison edits survive analytics, removal and clearing",()=>{
  const edit=compareIds=>({event_type:"compare_opened",metadata:{compareIds,comparisonEdit:true}});
  expect(savedComparison([edit(ids),{event_type:"compare_opened",metadata:{compareIds:[]}}],ids)).toEqual(ids);
  expect(savedComparison([edit(ids),edit([])],ids)).toEqual([]);
});

import {createCustomerSession,getCollaborativeSessionBundle,recordCustomerSessionEvent} from "../lib/supabase/data";
import {getSupabaseAdmin} from "../lib/supabase/server";
import {createEstimate} from "../lib/estimates/service";

test("publish kitchen, confirm, approve, reopen and prepare measured estimate",async()=>{
  const before=globalThis.fetch;
  const env={...process.env};
  const vendor={id:crypto.randomUUID(),business_category:"Kitchen",business_name:"QA Kitchen"};
  const session={id:crypto.randomUUID(),status:"active",selection_version:0,vendor_id:vendor.id};
  let rows=[],worksheet;
  const events=[];
  try{
    Object.assign(process.env,{NEXT_PUBLIC_APP_URL:"http://localhost:3000",NEXT_PUBLIC_SUPABASE_URL:"https://fixture.invalid",SUPABASE_SERVICE_ROLE_KEY:"test"});
    globalThis.fetch=async (url,init)=>{
      const u=new URL(url);
      expect(u.origin).toBe("https://fixture.invalid");
      const table=u.pathname.split("/").pop();
      const body=init.body?JSON.parse(init.body):null;
      const json=Response.json.bind(Response);
      switch(table){
        case "vendors":return json(vendor);
        case "sessions":return json(Object.assign(session,body));
        case "session_products":
          if(body)rows=body;
          return json(rows);
        case "products":return json(products);
        case "categories":case "product_images":case "product_options":return json([]);
        case "session_events":return init.method==="HEAD"?new Response(null):json(events);
        case "get_public_session_state":
          expect(body.p_token).toBe(session.share_token);
          return json({...session,productIds:ids,selectionVersion:session.selection_version,canRequestEstimate:true,events});
        case "record_public_session_event":
          expect(body.p_expected_version).toBe(session.selection_version);
          events.push({id:crypto.randomUUID(),event_type:body.p_type,metadata:body.p_metadata,product_id:body.p_product});
          return json(++session.selection_version);
        case "estimates":
          if(!body)return json([]);
          worksheet=body.worksheet;
          return json({id:crypto.randomUUID(),revision:1});
        default:throw Error("Unexpected table "+table);
      }
    };
    const context={vendor,client:getSupabaseAdmin()};
    const {session:{share_token:token}}=await createCustomerSession(context,sessionCreateSchema.parse({
      title:"QA kitchen",publish:true,productIds:ids,kitchenPlan:plan,
    }));
    expect(session.public_access).toBe("published");
    const send=(eventType,productId,metadata)=>recordCustomerSessionEvent(token,{
      requestId:crypto.randomUUID(),expectedVersion:session.selection_version,eventType,productId,metadata,
    });
    const version=(await getCollaborativeSessionBundle(token)).design.version;
    await expect(send("design_approved",null,{version})).rejects.toThrow(/review/i);
    for(const id of ids){
      await send("product_shortlisted",id,{selected:true});
      await send("product_decision",id,{decision:"confirmed"});
    }
    await send("design_approved",null,{version});
    expect((await getCollaborativeSessionBundle(token)).designApproval.version).toBe(version);
    await createEstimate(context,session.id,1);
    expect(worksheet.lines).toMatchObject([{productId:ids[0],quantity:"6"},{productId:ids[1],unit:"Square metre",quantity:"2.1"},{productId:null,name:"Kitchen installation"}]);
  }finally{
    globalThis.fetch=before;
    for(const key of ["NEXT_PUBLIC_APP_URL","NEXT_PUBLIC_SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY"]){
      if(env[key]===undefined)delete process.env[key];else process.env[key]=env[key];
    }
  }
});

import {kitchenQuantities, surfaceRefs,kitchenPlanSchema} from "../lib/kitchen-plan";
import {kitchenMaps} from "../lib/session/kitchen-materials";
import {approvedProduct,productId,variantId,materialId} from "./studio-fixtures";

test("only the proposal inherits manual component roles and only exact textures survive",()=>{
  expect(surfaceRefs(plan,0).worktop.id).toBe(ids[1]);
  expect(surfaceRefs(plan,1).worktop).toBeUndefined();
  const proposal=structuredClone(plan);
  const ref=proposal.views[0].refs.cabinet={id:productId,variant:variantId,materialId};
  const [resolved]=kitchenMaps(proposal,[approvedProduct]);
  expect(resolved.cabinet.metres).toEqual([1.8,1.8]);
  expect(resolved.cabinet.identity).toEqual({kind:"catalogue",productId,variantId});
  expect(resolved.worktop).toBeNull();
  ref.materialId=crypto.randomUUID();
  expect(kitchenMaps(proposal,[approvedProduct])[0].cabinet).toBeNull();
  delete ref.materialId;
  delete ref.variant;
  expect(kitchenMaps(proposal,[approvedProduct])[0].cabinet).toBeNull();
});
test("kitchen takeoff, waste and revision are reflected in approval",()=>{
  expect(kitchenQuantities("island")).toMatchObject({Cabinet:15,Hardware:15,Worktop:5.994});
  expect(kitchenQuantities("photos",{parts:[{kind:"cabinet",width:1.8,depth:.6},{kind:"worktop",width:3,depth:.6}],width:3,depth:4})).toMatchObject({Cabinet:3,Worktop:1.8,Floor:12});
  expect(kitchenAmount({...plan.parts[0],waste:5})).toBe("7");
  const revised=structuredClone(plan);
  revised.previousView=1;
  revised.parts[1].waste=10;
  const review=designReview(revised,products,[],"a");
  expect(review.lines[1].quantity).toBe("2.31");
  expect(review.version).not.toBe(designReview(plan,products,[],"a").version);
  expect(kitchenPlanSchema.safeParse({...revised,previousView:2}).success).toBe(false);
});

import {studioOptions,sampleOption} from "../lib/product-assets/catalogue-materials";
import {previewMaterial} from "../lib/product-assets/materials";
import {finishFields,finishGroups} from "../components/design-studio/designs";
import {existsSync} from "node:fs";

test("customer preview assets exist and leave studio sources intact",()=>{
  for(const field of finishFields)for(const material of Object.values(finishGroups[field].finishes)){
    const preview=previewMaterial(material);
    expect(previewMaterial(material)).toBe(preview);
    expect(material.maps.albedo.endsWith(".jpg")).toBe(true);
    for(const url of Object.values(preview.maps).filter(Boolean))expect(existsSync("public"+url),url).toBe(true);
  }
});
test("room photos need a deliberate crop and preserve image and variant identity",()=>{
  const product=structuredClone(approvedProduct);
  const image=product.assets[0];
  image.asset_type="photograph";
  image.asset_metadata={};
  product.variants[0].image_id=image.id;
  const selection={productId,materialId,variantId,crop:[.1,.2,.4,.3]};
  expect(studioOptions(product,"cabinet")).toHaveLength(0);
  const views=kitchenViews({...view,catalogue:{cabinet:selection}});
  const result=kitchenMaps({...plan,views},[product])[0].cabinet;
  expect(result.crop).toEqual(selection.crop);
  expect(result.label).toContain("sample preview");
  expect(sampleOption(product,"cabinet",undefined,true,selection)).toBeUndefined();
  expect(sampleOption(product,"cabinet",variantId,true,{...selection,crop:[.9,.2,.4,.3]})).toBeUndefined();
  image.asset_type="material_sample";
  expect(studioOptions(product,"cabinet")).toHaveLength(1);
  image.asset_type="technical";
  expect(studioOptions(product,"cabinet")).toHaveLength(0);
});

test("shared previews skip remapped finishes and preserve approval identity",async()=>{
  const sharp=(await import("sharp")).default;
  const jpeg=await sharp({create:{width:240,height:128,channels:3,background:"tan"}}).jpeg().toBuffer();
  const image="data:image/jpeg;base64,"+jpeg.toString("base64");
  const rows=await snapshotWithPreviews(plan,ids,[image,image]);
  const restored=readKitchen(ids.map(id=>({product_id:id,sales_note:rows.get(id)})));
  expect(restored.posters[0]).toBeNull();
  expect(restored.posters[1]).toMatch(/^data:image\/webp/);
  expect(designReview(restored,products,[],"session").version).toBe(designReview(plan,products,[],"session").version);
  expect(await snapshotWithPreviews(plan,ids,[null,"invalid"])).toEqual(kitchenNotes(plan,ids));
});
