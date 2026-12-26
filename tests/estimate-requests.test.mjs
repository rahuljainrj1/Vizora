import test from "node:test";
import assert from "node:assert/strict";
import { requestProducts } from "../lib/estimates/request-products.ts";

const oak = {id:"oak", name:"Oak", sku:"O1", finish:"Matte"};
const tile = {id:"tile", name:"Tile", sku:"T2", finish:"Satin"};
const library = new Map([[oak.id,oak],[tile.id,tile]]);
const selected = {id:"oak",selected:true,status:"selected",question:""};
const confirmed = {id:"tile",selected:true,status:"confirmed",question:""};

test("pricing a subset does not include other confirmed products or change decisions", () => {
  const rows = [Object.freeze(selected), confirmed];
  assert.deepEqual(requestProducts([oak], rows, library), {conflict:null, products:[oak]});
  assert.equal(selected.status,"selected");
});

test("price requests never silently include excluded items or become partial drafts", () => {
  for (const update of [{selected:false},{status:"excluded"},{status:"alternative"},{question:"Which size?"}]) {
    assert.deepEqual(requestProducts([tile,oak], [confirmed,{...selected,...update}], library),
      {conflict:"Oak",products:[]});
  }
  const changed = new Map(library);
  changed.set("oak",{...oak,sku:"O2"});
  assert.equal(requestProducts([oak],[selected],changed).conflict,"Oak");
  assert.equal(requestProducts([oak],[selected],new Map()).conflict,"Oak");
});
