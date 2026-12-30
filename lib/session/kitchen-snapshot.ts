import { deflateRawSync, inflateRawSync } from "node:zlib";
import { surfaceRefs, kitchenPlanSchema, type KitchenPlan } from "../kitchen-plan";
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

// Thumbnails are optional. Reserve space for the complete proposal first.
export async function snapshotWithPreviews(input:KitchenPlan,ids:string[],images?:(string|null)[]){
  const plan={...input,posters:undefined};
  let rows=kitchenNotes(plan,ids);
  const posters:(string|null)[]=plan.views.map(()=>null);
  for(const [i,view] of plan.views.entries()){
    const image=images?.[i];
    if(!image||Object.keys(surfaceRefs(plan,i)).length!==Object.keys(view.refs).length)continue;
    try{
      const sharp=(await import("sharp")).default;
      const source=sharp(Buffer.from(image.split(",")[1],"base64"),{limitInputPixels:240*128});
      if((await source.metadata()).format!=="jpeg")continue;
      for(const width of [240,144,96]){
        const bytes=await source.clone().resize({width}).webp({quality:60}).toBuffer();
        if(bytes.length>11000)continue;
        posters[i]="data:image/webp;base64,"+bytes.toString("base64");
        try{rows=kitchenNotes({...plan,posters},ids);break;}
        catch{posters[i]=null;}
      }
    }catch{posters[i]=null;}
  }
  return rows;
}
