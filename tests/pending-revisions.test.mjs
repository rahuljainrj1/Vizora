import { test } from "node:test";
import assert from "node:assert/strict";
import { pendingRevisions } from "../lib/owner-metrics.ts";

const session = {id:"a",title:"Kitchen",status:"active",follow_up_handled_through:"2026-12-26T12:00:00Z"};
const request = {session_id:"a",id:"original",revision:1,status:"changes_requested",responded_at:"2025-01-01T00:00:00Z",change_request:"  Replace the handles  "};
const draft = {...request,id:"copy",revision:2,status:"draft",revised_from:"original",responded_at:null};
const report = (...quotes) => pendingRevisions([session],quotes);

test("unresolved customer requests persist across acknowledgements and dashboard periods", () => {
  const result = report(request);
  assert.equal(result.rows[0].note,"Replace the handles");
  assert.equal(result.rows[0].draftId,undefined);
  assert.ok(result.handledIds.has("original"));
});
test("draft stays actionable and distinguishes a copied revision from an independent draft", () => {
  const [row] = report(draft,request).rows;
  assert.equal(row.estimateId,"original");
  assert.equal(row.draftId,"copy");
  assert.equal(row.linked,true);
  assert.equal(report(request,{...draft,revised_from:null}).rows[0].linked,false);
});
test("new customer links supersede earlier requests without leaving stale follow-ups", () => {
  for (const status of ["shared","accepted","expired"]) {
    const result = report({...draft,status},request);
    assert.equal(result.rows.length,0);
    assert.ok(result.handledIds.has("original"));
  }
});
test("only latest feedback is shown and oldest waiting customer appears first", () => {
  const result = pendingRevisions([session,{...session,id:"b"}],[
    {...request,revision:2,id:"new",responded_at:"2026-12-25T00:00:00Z"},request,{...request,id:"other",session_id:"b"}]);
  assert.deepEqual(result.rows.map(row=>row.estimateId),["other","new"]);
  assert.equal(result.handledIds.size,3);
});
test("archived and closed deals leave the list without swallowing new post-close activity", () => {
  for (const state of [{status:"archived"},{sale:{result:"won"}},{sale:{result:"lost"}}]) {
    const result = pendingRevisions([{...session,...state}],[request]);
    assert.equal(result.rows.length,0);
    assert.equal(result.handledIds.size,0);
  }
});
