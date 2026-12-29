import test from "node:test";
import assert from "node:assert/strict";
import { railGroup, variantRange, variantRate } from "../lib/catalogue/railing.mjs";
import { approvedRailings } from "../lib/catalogue/approved-railings.mjs";
import { supplierTerms, newEstimateLine } from "../lib/estimates/calculation.ts";
import { suggestedSpace, showroomOptions } from "../lib/showroom.ts";

test("showrooms retain legacy types and suggest a relevant space", () => {
  assert.equal(suggestedSpace("Aluminium Railings"), "Balcony");
  assert.equal(suggestedSpace("Wardrobes"), "Bedroom");
  assert.equal(suggestedSpace("Tiles"), "Bathroom");
  assert.equal(suggestedSpace(null), "Kitchen");
  assert.ok(showroomOptions("Lighting").some(o => o.value === "Lighting"));
});

test("separate handrail sections from spares and unrelated fittings", () => {
  for (const [sku, expected] of [["CHR-8 Oval","Handrails"],["CHR-8 End Cap","Accessories"],["CHR-8 90° Bend","Connectors"],["BRCV 63100","Railing systems"]])
    assert.equal(railGroup({sku}), expected);
  assert.equal(railGroup({name:"Cabinet bracket"}),null);
  assert.equal(railGroup({name:"Glass to Handrail",sku:"CRE-2"}),"Connectors");
  assert.equal(railGroup({sku:"CRS-14"}),"Accessories");
  assert.equal(railGroup({name:"Glass panel"},true),"Glass panels");
});

test("rate ranges require complete matching currency and units", () => {
  const variants = ["Dark Color INR 875 RFT","Wood Color INR 1000 RFT","Metallic color INR 1625 RFT"].map(label=>({label}));
  assert.equal(variantRange(variants),"₹875–₹1,625 / RFT");
  for(const label of ["Ask for price","USD 42 RFT","INR 550 PCS"]) assert.equal(variantRange([...variants,{label}]),"");
  assert.equal(variantRate("INR 90 or INR 100 RFT"),null);
  assert.equal(variantRate("Metallic INR 1,625 RFT").price,"1625");
});

test("new quotes need an explicit SKU, currency and matching unit for a supplier price", () => {
  const snapshot = {id:"p",sku:"CHR-8",variants:[{id:"oak",sku:"",label:"Wood INR 1000 RFT"}]};
  assert.equal(newEstimateLine("x",snapshot).unitPrice,"");
  assert.deepEqual(supplierTerms(snapshot,"oak","INR"),{unit:"Running foot",unitPrice:""});
  assert.equal(supplierTerms(snapshot,"oak","INR","confirmed").unitPrice,"1000");
  assert.equal(supplierTerms(snapshot,"oak","USD","confirmed").unitPrice,"");
  assert.equal(newEstimateLine("x",{...snapshot,variants:[],defaultUnit:"Running foot"}).unit,"Running foot");
});

test("renamed documents work, pending and cross-document candidates never authorize products", async () => {
  const records = {
    categories:[],
    catalog_documents:[{id:"doc",name:"Riverside 2026.pdf"}],
    catalogue_candidates:[
      {document_id:"doc",status:"active",product_id:"ok"},
      {document_id:"other",status:"active",product_id:"wrong"},
      {document_id:"doc",status:"pending_review",product_id:"pending",sku:"CHR-8"},
    ],
    products:["ok","wrong","pending"].map(id=>({id,sku:"CHR-8",name:"Handrail",source_document_id:"doc"})),
  };
  const client = {from(name){
    let scoped = false;
    return { select(){return this},in(){return this},order(){return this},
      eq(field,value){if(field==="vendor_id" && value==="owner") scoped=true;return this},
      range(){assert.ok(scoped);return {data:records[name]}} };
  }};
  const result=await approvedRailings(client,"owner");
  assert.deepEqual(result.products.map(p=>p.id),["ok"]);
  assert.equal(result.pending,1);
});

test("measured pricing requires the selected finish and compatible units", async () => {
  const { railingPrice } = await import("../lib/catalogue/railing.mjs");
  const product = {options:[{id:"wood",label:"Wood Color INR 1000 RFT"}]};
  const part = {variant:"wood",basis:"Running foot"};
  assert.equal(railingPrice(product,part,"30.1837").cents,3018370);
  for (const change of [{variant:""},{variant:"deleted"},{basis:"Running metre"},{basis:"Reference only"}]) {
    assert.equal(railingPrice(product,{...part,...change},"30.1837").cents,null);
  }
});
