import { deflateRawSync, inflateRawSync } from "node:zlib";
import { kitchenPlanSchema, type KitchenPlan } from "../kitchen-plan";
export const kitchenMarker="[vizora-kitchen-v1]";
export function kitchenNotes(plan:KitchenPlan,ids:string[]) {
  const data=deflateRawSync(JSON.stringify(plan)).toString("base64");
  const size=Math.ceil(data.length/ids.length);
  if(size>3500)throw new Error("This kitchen is too large. Remove an alternative or simplify the layout.");
  return new Map(ids.map((id,i)=>[id,kitchenMarker+i+"/"+ids.length+":"+data.slice(i*size,(i+1)*size)+"\n"]));
}
export function readKitchen(rows:{sales_note?:string|null;product_id:string}[]) {
  const chunks:string[]=[];
  for(const row of rows){
    const note=row.sales_note??"";
    if(!note.startsWith(kitchenMarker))continue;
    const match=/^(\d+)\/(\d+):([A-Za-z0-9+/=]*)\n/.exec(note.slice(kitchenMarker.length));
    if(!match||+match[2]!==rows.length||+match[1]>=rows.length)return;
    chunks[+match[1]]=match[3];
  }
  if(!chunks.length||Object.keys(chunks).length!==rows.length)return;
  try {
    const plan=kitchenPlanSchema.parse(JSON.parse(inflateRawSync(Buffer.from(chunks.join(""),"base64"),{maxOutputLength:100000}).toString()));
    if(plan.parts.length===rows.length&&plan.parts.every(p=>rows.some(r=>r.product_id===p.id)))return plan;
  } catch { return; }
}
