import {sampleCropSchema} from "./product-assets/materials";
import { z } from "zod";
import { photoFinishSchema, photoRoomSchema } from "./kitchen-rendering/photo-layout";
import type { KitchenDesign } from "@/components/design-studio/designs";

const surfaces = ["cabinet","worktop","backsplash","floor","wall"] as const;
const viewSchema = photoFinishSchema.extend({
  layout:z.enum(["straight","corner","island","photos"]),
  lighting:z.enum(["daylight","warm","showroom"]),
  wall:z.literal("plaster"),
  refs:z.partialRecord(z.enum(surfaces),z.object({id:z.uuid(), materialId:z.uuid().optional(),crop:sampleCropSchema.optional(),variant:z.uuid().optional(),name:z.string().max(180).optional()})),
});
const amount = z.string().regex(/^\d{1,4}(\.\d{1,3})?$/).refine(v=>+v>0);
export const kitchenPlanSchema = z.object({
  room:photoRoomSchema.optional(),
  previousView:z.number().int().min(1).max(4).optional(),
  posters:z.array(z.string().max(16000).regex(/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/).nullable()).max(5).optional(),
  views:z.array(viewSchema).min(1).max(5),
  parts:z.array(z.object({id:z.uuid(),role:z.enum(["Cabinet","Worktop","Backsplash","Floor","Wall","Hardware","Other"]),
    quantity:amount,unit:z.enum(["Each","Set","Running metre","Square metre","Square foot","Running foot"]),
    waste:z.number().min(0).max(50).optional(),depth:amount.optional()})).min(1).max(100),
  installation:z.boolean(),
}).refine(p=>!p.previousView||p.previousView<p.views.length)
  .refine(p=>p.views.every(v=>v.layout!=="photos"||p.room))
  .refine(p=>new Set(p.parts.map(x=>x.id)).size===p.parts.length)
  .refine(p=>Object.values(p.views[0].refs).every(r=>p.parts.some(x=>x.id===r.id)))
  .refine(p=>p.parts.every(x=>!["Each","Set"].includes(x.unit)||Number.isInteger(+x.quantity)))
  .refine(p=>p.parts.every(x=>new Set(Object.values(p.views[0].refs).filter(r=>r.id===x.id).map(r=>r.variant)).size<=1))
  .refine(p=>p.parts.every(x=>!x.depth||(x.unit==="Square metre"||x.unit==="Square foot")&&+kitchenAmount(x)>0));
export type KitchenPlan = z.infer<typeof kitchenPlanSchema>;
export type KitchenPart = KitchenPlan["parts"][number];
export function kitchenAmount(p:{quantity:string;depth?:string;waste?:number;unit?:string}) {
  if(p.waste){
    const gross=Number(p.quantity)*Number(p.depth??1)*(100+p.waste)/100;
    return String(["Each","Set"].includes(p.unit??"")?Math.ceil(gross-1e-9):+gross.toFixed(4));
  }
  return p.depth ? String(+(Number(p.quantity)*Number(p.depth)).toFixed(4)) : p.quantity;
}
export function kitchenViews(design:KitchenDesign) {
  const views = [design,...design.options??[]].filter(d=>d.layout!=="gallery").map(d=>viewSchema.parse({
    ...d,backsplash:d.backsplash==="masonry"?"subway":d.backsplash,refs:Object.fromEntries(surfaces.flatMap(k=>{
      const ref=d.catalogue?.[k];
      return ref?[[k,{id:ref.productId,materialId:ref.materialId,crop:ref.crop,variant:ref.variantId}]]:[];
    })),
  }));
  return views.filter((v,i)=>views.findIndex(other=>JSON.stringify(other)===JSON.stringify(v))===i);
}
export function linkedIds(views:KitchenPlan["views"]){
  return [...new Set(views.flatMap(v=>Object.values(v.refs).map(r=>r.id)))];
}
export function kitchenRole(view:KitchenPlan["views"][number],id:string):KitchenPart["role"] {
  const key=surfaces.find(k=>view.refs[k]?.id===id);
  return key ? ({cabinet:"Cabinet",worktop:"Worktop",backsplash:"Backsplash",wall:"Wall",floor:"Floor"} as const)[key] : "Other";
}

// Only the proposal has a bill of materials. Never infer an alternative from it.
export function surfaceRefs(plan:KitchenPlan,index:number){
  const refs={...plan.views[index].refs};
  if(index===0)for(const key of surfaces){
    const matches=plan.parts.filter(p=>p.role.toLowerCase()===key);
    if(!refs[key]&&matches.length===1)refs[key]={id:matches[0].id};
  }
  return refs;
}

// Gross slab areas before cutouts. Preset runs mirror geometry.js.
export function kitchenQuantities(layout:KitchenDesign["layout"],room?:KitchenPlan["room"]){
  const corner=layout==="corner", island=layout==="island";
  let count=corner?13:island?15:12;
  let top=corner?3.02*.68+2.947*.67:4.94*.68+(island?2.22*1.187:0);
  let splash=corner?3.02*.64+2.87*.052:4.94*.64;
  if(layout==="photos"){
    count=top=splash=0;
    for(const p of room?.parts??[]){
      if(p.kind==="cabinet")count+=Math.max(1,Math.round(Math.max(p.width,p.depth)/.6));
      if(p.kind==="worktop")top+=p.width*p.depth;
      if(p.kind==="backsplash")splash+=Math.max(p.width,p.depth)*p.height;
    }
  }
  return {Cabinet:count,Hardware:count,Worktop:+top.toFixed(3),Backsplash:+splash.toFixed(3),Floor:layout==="photos"&&room?+(room.width*room.depth).toFixed(3):0,Wall:0,Other:0};
}
