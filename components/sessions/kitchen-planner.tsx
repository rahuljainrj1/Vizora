"use client";

import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { kitchenAmount, type KitchenPart } from "@/lib/kitchen-plan";
import type { ProductWithImages } from "@/lib/types";

export function KitchenPlanner({quantities,parts,products,change,installation,setInstallation}:{
  quantities:Record<KitchenPart["role"],number>;parts:KitchenPart[];products:ProductWithImages[];change:(p:KitchenPart)=>void;
  installation:boolean;setInstallation:(value:boolean)=>void;
}){
  return <section className="vizora-panel grid gap-4 p-4 text-detail">
    <h3 className="vizora-section-label">Kitchen measurements</h3>
    <p>Suggested quantities use cabinet modules and gross slab areas before cutouts. Photo layouts assume 60 cm modules. Allow one hardware set per cabinet. Verify on site and split quantities across products where needed.</p>
    {parts.map((p,i)=>{
      const area=p.unit.startsWith("Square");
      const name=products[i].name;
      return <fieldset key={p.id} className="min-w-0 border-t border-hairline pt-2">
        <legend className="break-words font-medium">{name}</legend>
        <div className="vizora-form-grid">
          <label>Component<Select value={p.role} onChange={e=>{
            const role=e.target.value as KitchenPart["role"];
            change({...p,role,quantity:String(quantities[role]||""),depth:undefined,unit:role==="Hardware"?"Set":role==="Cabinet"||role==="Other"?"Each":"Square metre"});
          }}>
            {["Cabinet","Worktop","Backsplash","Floor","Wall","Hardware","Other"].map(x=><option key={x}>{x}</option>)}
          </Select></label>
          <label>Unit<Select value={p.unit} onChange={e=>change({...p,unit:e.target.value as KitchenPart["unit"],depth:undefined})}>
            {["Each","Set","Running metre","Square metre","Running foot","Square foot"].map(x=><option key={x}>{x}</option>)}
          </Select></label>
          <label>{area?"Area or length":"Quantity"}<Input required inputMode="decimal" value={p.quantity} onChange={e=>change({...p,quantity:e.target.value})}/></label>
          {area&&<label>Depth (optional)<Input inputMode="decimal" value={p.depth??""} onChange={e=>change({...p,depth:e.target.value||undefined})}/></label>}
          <label>Waste (%)<Input type="number" min="0" max="50" step="0.1" value={p.waste??""} placeholder="0" onChange={e=>change({...p,waste:e.target.value?Number(e.target.value):undefined})}/></label>
        </div>
        {parts.filter(x=>x.role===p.role).length>1&&quantities[p.role]>0&&<p role="alert">Multiple products share this component. Split the suggested total of {quantities[p.role]} between them.</p>}
        {(p.depth||!!p.waste)&&Number(kitchenAmount(p))>0&&<p>{kitchenAmount(p)} {p.unit}</p>}
      </fieldset>;
    })}
    <label><input type="checkbox" name="verifiedKitchen" required/> I have checked quantities and units. Final dimensions require site verification.</label>
    <label><input type="checkbox" checked={installation} onChange={e=>setInstallation(e.target.checked)}/> Include installation as a separate estimate line</label>
  </section>;
}
