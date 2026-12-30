"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/option-select";
import { railingPrice, railGroup, productRate, variantRate, rateSummary } from "@/lib/catalogue/railing.mjs";
import { bases, blankPlan, blankRun, locations, planSchema, quantity, systems, totals, type Plan, type Part } from "@/lib/railing-plan";
import type { ProductWithImages } from "@/lib/types";

const groups: Record<Plan["system"], string[]> = {
  "Glass with base profile": ["Base profiles", "Glass panels", "Handrails", "Connectors", "Accessories"],
  "Glass with posts": ["Railing systems", "Glass panels", "Handrails", "Connectors", "Accessories"],
  "Metal bars": ["Railing systems", "Handrails", "Connectors", "Accessories"],
  "Handrail only": ["Handrails", "Connectors", "Accessories"],
  Custom: ["Railing systems", "Handrails", "Base profiles", "Glass panels", "Connectors", "Accessories", "Installation"],
};

function choice(values: readonly string[]) {
  return values.map(value => ({value, label:value}));
}
function defaultPart(product: ProductWithImages): Part {
  const group = railGroup(product, true);
  const unit = productRate(product)?.unit;
  const basis = unit === "RMT" ? "Running metre" : unit === "RFT" ? "Running foot" :
    unit ? "Reference only" : group === "Handrails" || group === "Base profiles" ? "Running foot" :
    /end ?cap/i.test(product.name) ? "Exposed ends" : /bend/i.test(product.name) ? "Corners" : "Reference only";
  return {id:product.id, basis, count:"1", variant:""};
}
export function withParts(plan: Plan, products: ProductWithImages[]): Plan {
  const existing = new Map(plan.parts.map(p => [p.id,p]));
  return {...plan,parts:products.map(product => existing.get(product.id) ?? defaultPart(product))};
}

function linked(main: ProductWithImages, child: ProductWithImages) {
  const attrs = child.catalogue_attributes;
  return main.source_document_id && main.source_document_id === child.source_document_id &&
    main.sku && attrs && typeof attrs === "object" && !Array.isArray(attrs) &&
    attrs.parentSku === main.sku && main.id !== child.id && child.status !== "archived";
}

export function RailingPlanner({plan, change, products, selected, add, openPicker}: {
  plan: Plan | null; change: (value: Plan | null) => void;
  products: ProductWithImages[]; selected: ProductWithImages[];
  add: (id:string) => void; openPicker: (e:React.MouseEvent<HTMLButtonElement>) => void;
}) {
  if (!plan) return <Button type="button" variant="outline" className="justify-self-start" onClick={() => change(blankPlan())}>Add railing measurements</Button>;
  const update = (patch:Partial<Plan>) => change({...plan,...patch});
  const setPart = (id:string,patch:Partial<Part>) => update({parts:plan.parts.map(p=>p.id===id ? {...p,...patch}:p)});
  const valid = planSchema.safeParse({...plan,parts:[]}).success;
  const total = totals(plan);
  const selectedIds = new Set(selected.map(p=>p.id));
  const choices = products.filter(p=>!selectedIds.has(p.id) && p.status !== "archived");
  const spares = choices.filter(p=>selected.some(s=>linked(s,p) &&
    products.filter(candidate=>candidate.source_document_id===s.source_document_id && candidate.sku===s.sku).length===1));
  return <section aria-label="Railing plan" className="vizora-panel grid min-w-0 gap-4 p-4 text-detail">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">Railing measurements</h3>
      <Button type="button" size="chip" variant="ghost" onClick={()=>change(null)}>Remove plan</Button>
    </div>
    <div className="vizora-form-grid">
      <label>Location<OptionSelect label="Railing location" options={choice(locations)} value={plan.location}
        onValueChange={v=>update({location:v as Plan["location"]})}/></label>
      <label>System<OptionSelect wrapLabel label="Railing system" options={choice(systems)} value={plan.system}
        onValueChange={v=>update({system:v as Plan["system"]})}/></label>
      <label>Mounting<OptionSelect label="Railing mounting" options={choice(["Undecided","Top mount","Face mount","Wall mount"])}
        value={plan.mount} onValueChange={v=>update({mount:v as Plan["mount"]})}/></label>
      <label>Measure in<OptionSelect label="Measurement unit" options={choice(["m","ft","mm"])} value={plan.unit}
        disabled={plan.runs.some(r=>!!r.length || +r.rise>0 || +r.opening>0)}
        onValueChange={v=>update({unit:v as Plan["unit"]})}/></label>
    </div>
    <div className="vizora-form-grid">
      {([
        ["heightMm","Rail height (mm)","1000",200,5000],
        ["frameMm","Frame thickness (mm)","45",5,250],
        ["bayMm","Maximum bay (mm)","1100",100,5000],
        ["glassMm","Glass thickness (mm)","14",1,100],
        ["transparency","Glass transparency (%)","52",0,100],
      ] as const).map(([field,label,hint,min,max])=>{
        if (!plan.system.startsWith("Glass") && (field==="glassMm" || field==="transparency")) return null;
        const value=plan[field];
        const invalid=value!==undefined && (!/^\d+$/.test(value) || +value<min || +value>max);
        return <label key={field}>{label}<Input inputMode="numeric" aria-label={label} aria-invalid={invalid}
          value={value ?? ""} placeholder={"Preview "+hint} maxLength={4} onChange={e=>update({[field]:e.target.value || undefined})}/>
          {invalid && <span className="text-caption text-danger">Enter a whole number from {min} to {max}.</span>}</label>;
      })}
    </div>
    <p className="text-caption text-body">Enter each straight run separately. For stairs enter horizontal distance and vertical rise. Deduct openings measured along the rail. Use zero for no rise or opening.</p>
    {plan.runs.map((run,i)=>{
      const edit = (key:keyof typeof run,value:string) => update({runs:plan.runs.map((r,j)=>j===i?{...r,[key]:value,...(key==="opening" && !+value ? {offset:undefined} : {})}:r)});
      return <fieldset key={i} className="grid min-w-0 grid-cols-2 gap-2 border-t border-hairline pt-3 sm:grid-cols-4">
        <label>Run name<Input aria-label={`Run ${i+1} name`} value={run.label} maxLength={40} onChange={e=>edit("label",e.target.value)}/></label>
        {(["length","rise","opening"] as const).map(k=>{
          const label = {length:"Horizontal",rise:"Rise",opening:"Opening"}[k];
          return <label key={k}>{label} ({plan.unit})<Input aria-label={`Run ${i+1} ${label}`} inputMode="decimal"
            value={run[k]} maxLength={11} onChange={e=>edit(k,e.target.value)}/></label>;
        })}
        {i>0 && <label className="col-span-2">Turn from previous run (°)
          <Input aria-label={`Run ${i+1} turn`} placeholder="Leave blank for a separate run" value={run.turn ?? ""}
            maxLength={4} onChange={e=>update({runs:plan.runs.map((r,j)=>j===i?{...r,turn:e.target.value || undefined}:r)})}/>
          <span className="text-caption text-body">Use 90 for left, −90 for right or 0 for straight.</span>
          {run.turn && (!/^-?\d+$/.test(run.turn) || Math.abs(+run.turn)>=180) && <span className="block text-caption text-danger">Enter whole degrees from −179 to 179.</span>}
        </label>}
        {+run.opening > 0 && <label className="col-span-2">Opening start along rail ({plan.unit})
          <Input aria-label={`Run ${i+1} opening start`} inputMode="decimal" placeholder="Centered in preview"
            maxLength={11} value={run.offset ?? ""} onChange={e=>edit("offset",e.target.value)}/>
          <span className="text-caption text-body">Measure from the start of the run. Leave blank if unknown.</span>
        </label>}
        {plan.runs.length>1 && <Button type="button" variant="ghost" size="chip" onClick={()=>update({runs:plan.runs.filter((_,j)=>i!==j).map((r,j)=>j===i?{...r,turn:undefined}:r)})}>Remove run {i+1}</Button>}
      </fieldset>;
    })}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Button type="button" variant="outline" size="compact" disabled={plan.runs.length>=20}
        onClick={()=>update({runs:[...plan.runs,blankRun(plan.runs.length+1)]})}>Add run</Button>
      <output className="font-semibold tabular-nums">{valid ? `Net length · ${+total.metres.toFixed(4)} m / ${+total.feet.toFixed(4)} ft` : "Check lengths and openings"}</output>
    </div>
    <div className="grid grid-cols-2 gap-3">
      {(["ends","corners"] as const).map(key=><label key={key}>{key==="ends"?"Exposed ends":"Corners"}
        <Input inputMode="numeric" maxLength={4} value={plan[key]} onChange={e=>update({[key]:e.target.value})}/></label>)}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">Components</h3>
      <Button type="button" size="compact" variant="outline" onClick={openPicker}>Search by SKU or name</Button>
    </div>
    <div className="vizora-form-grid">
      {groups[plan.system].map(group=>{
        const items = choices.filter(p=>railGroup(p,true)===group);
        if (!items.length) return null;
        return <OptionSelect key={group} label={group} value="" placeholder={group}
          onValueChange={add} options={items.map(p=>({value:p.id,
            label:[p.name,p.sku!==p.name && p.sku,rateSummary(p)].filter(Boolean).join(" · ")}))}/>;
      })}
    </div>
    <p className="text-caption text-body">Check each quantity against the supplier specification. Reference items stay in the selection without a measured quantity. Confirm site dimensions and fit before ordering.</p>
    {selected.map((product,i)=>{
      const part = plan.parts[i];
      const amount = valid && quantity(plan,part);
      const {rate, matchesUnit, cents} = railingPrice(product,part,amount);
      return <div key={product.id} className="grid min-w-0 gap-2 border-t border-hairline pt-3">
        <div className="flex items-center justify-between gap-2">
          <strong className="min-w-0 break-words">{[product.name, product.sku!==product.name && product.sku].filter(Boolean).join(" · ")}</strong>
          <Button type="button" size="chip" variant="ghost" aria-label={`Remove component ${product.name}`} onClick={()=>add(product.id)}>Remove</Button>
        </div>
        {product.options.length>0 && <OptionSelect wrapLabel label={`Finish for ${product.name}`} value={part.variant || "none"}
          options={[{value:"none",label:"Choose finish later"},...product.options.map(o=>({value:o.id,label:o.label}))]}
          onValueChange={id=>{
            const unit=variantRate(product.options.find(o=>o.id===id)?.label ?? "")?.unit;
            setPart(part.id,{variant:id==="none"?"":id,basis:unit==="RFT"?"Running foot":unit==="RMT"?"Running metre":part.basis});
          }}/>}
        <div className="grid grid-cols-[minmax(0,1fr)_6rem] items-center gap-2">
          <OptionSelect wrapLabel label={`Quantity basis for ${product.name}`} value={part.basis}
            options={choice(bases)} onValueChange={basis=>setPart(part.id,{basis:basis as Part["basis"]})}/>
          {part.basis==="Manual count" ? <Input aria-label={`Count for ${product.name}`} inputMode="numeric" value={part.count}
            maxLength={4} onChange={e=>setPart(part.id,{count:e.target.value})}/> :
            <span className="text-right tabular-nums break-all">{amount || "—"}</span>}
        </div>
        {amount && +amount>0 && rate && <p className="text-caption text-body">
          {matchesUnit && cents !== null ? `Material only · ${amount} × ${rate.currency} ${rate.price} / ${rate.unit} = ${new Intl.NumberFormat("en-IN",{style:"currency",currency:rate.currency}).format(cents/100)}`
            : matchesUnit ? "Check the supplier price." : `Supplier unit is ${rate.unit}. Check the unit and price before quoting.`}
        </p>}
        {amount==="0" && <p className="text-caption text-danger">Enter a positive quantity or choose Reference only.</p>}
      </div>;
    })}
    {spares.length>0 && <details><summary className="cursor-pointer font-medium">Supplier-linked parts ({spares.length})</summary>
      {spares.map(p=><div key={p.id} className="flex items-center justify-between gap-2 py-2">
        <span>{p.name} · {p.sku} {rateSummary(p)}</span>
        <Button type="button" variant="outline" size="chip" onClick={()=>add(p.id)}>Add</Button>
      </div>)}</details>}
  </section>;
}
