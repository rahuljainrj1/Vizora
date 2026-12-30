import { z } from "zod";
import type { EstimateLine } from "./estimates/calculation";

export const locations = ["Balcony", "Terrace", "Staircase", "Indoor", "Other"] as const;
export const systems = ["Glass with base profile", "Glass with posts", "Metal bars", "Handrail only", "Custom"] as const;
export const bases = ["Running foot", "Running metre", "Per run", "Exposed ends", "Corners", "Manual count", "Reference only"] as const;
const distance = z.string().regex(/^\d{1,6}(\.\d{1,4})?$/);
const count = z.string().regex(/^\d{1,4}$/);
const dimension = (min:number,max:number) => count.refine(value=>+value>=min && +value<=max).optional();
const run = z.object({
  turn: z.string().regex(/^-?\d{1,3}$/).refine(value=>Math.abs(+value)<180).optional(),
  label: z.string().trim().min(1).max(40), length: distance, rise: distance, opening: distance, offset: distance.or(z.literal("")).optional(),
}).refine(r => +r.length > 0 && Math.hypot(+r.length, +r.rise) > +r.opening, "Opening must be shorter than the run.")
  .refine(r => !r.offset || (+r.opening > 0 && +r.offset + +r.opening <= Math.hypot(+r.length, +r.rise) + 1e-9),
    "Opening must fit within the run.");
const component = z.object({
  id: z.uuid(), basis: z.enum(bases), count, variant: z.union([z.uuid(), z.literal("")]),
});
export const planSchema = z.object({
  heightMm: dimension(200,5000), frameMm: dimension(5,250), bayMm: dimension(100,5000),
  glassMm: dimension(1,100), transparency: dimension(0,100),
  location: z.enum(locations), system: z.enum(systems),
  mount: z.enum(["Undecided", "Top mount", "Face mount", "Wall mount"]),
  unit: z.enum(["m", "ft", "mm"]), runs: z.array(run).min(1).max(20),
  ends: count, corners: count, parts: z.array(component).max(100),
}).superRefine((plan, ctx) => {
  if (new Set(plan.parts.map(p => p.id)).size !== plan.parts.length)
    ctx.addIssue({code:"custom",message:"Duplicate components."});
  if (plan.unit !== "mm" && plan.runs.some(r => +r.length > 10000 || +r.rise > 10000))
    ctx.addIssue({code:"custom",message:"Check the measurement unit."});
  for (const part of plan.parts) {
    if (part.basis !== "Reference only" && Number(quantity(plan,part)) <= 0)
      ctx.addIssue({code:"custom",message:"Set a positive quantity or choose Reference only."});
  }
});
export type Plan = z.infer<typeof planSchema>;
export type Part = Plan["parts"][number];
export const blankRun = (index: number) => ({label:"Run " + index, length:"", rise:"0", opening:"0"});
export function blankPlan(): Plan {
  return {location:"Balcony",system:systems[0],mount:"Undecided",unit:"m",runs:[blankRun(1)],ends:"0",corners:"0",parts:[]};
}

export function totals(plan: Plan) {
  const factor = {m:1,ft:0.3048,mm:0.001}[plan.unit];
  const metres = plan.runs.reduce((sum,r) => sum + (Math.hypot(+r.length,+r.rise) - +r.opening)*factor,0);
  return {metres, feet:metres/0.3048};
}
export function quantity(plan: Plan, part: Part) {
  switch (part.basis) {
    case "Running foot": return String(+totals(plan).feet.toFixed(4));
    case "Running metre": return String(+totals(plan).metres.toFixed(4));
    case "Per run": return String(plan.runs.length);
    case "Exposed ends": return String(+plan.ends);
    case "Corners": return String(+plan.corners);
    case "Manual count": return String(+part.count);
    case "Reference only": return "";
  }
}
export function planNote(plan: Plan, part?: Part) {
  const total = totals(plan);
  return [
    [plan.location, plan.system, plan.mount].join(" · "),
    ...[plan.heightMm && "Height "+plan.heightMm+" mm", plan.frameMm && "Frame "+plan.frameMm+" mm",
      plan.bayMm && "Maximum bay "+plan.bayMm+" mm", plan.glassMm && "Glass "+plan.glassMm+" mm",
      plan.transparency && "Transparency "+plan.transparency+"%"].filter(Boolean),
    ...plan.runs.map((r,i) => r.label + (i && r.turn ? " ("+turnLabel(r.turn)+")" : "") + ": " + r.length + " " + plan.unit + " horizontal, rise " + r.rise + " " + plan.unit + ", opening " + r.opening + " " + plan.unit +
      (+r.opening ? (r.offset ? " starting at " + r.offset + " " + plan.unit : " (position unspecified)") : "")),
    `Net ${+total.metres.toFixed(4)} m / ${+total.feet.toFixed(4)} ft · ${plan.ends} ends · ${plan.corners} corners`,
    ...(part ? [part.basis + (quantity(plan,part) ? ": " + quantity(plan,part) : "")] : []),
  ].join("\n");
}

export function measuredLine(line: EstimateLine, plan: Plan, part: Part): EstimateLine {
  if (part.basis === "Reference only") return line;
  const unit = part.basis === "Running foot" || part.basis === "Running metre" ? part.basis : "Each";
  return {...line, unit, quantity:quantity(plan,part), unitPrice:unit === line.unit ? line.unitPrice : ""};
}

// Only expose numeric quantities for products already in the customer selection.
// Run labels, supplier option IDs, costs and staff notes stay in the workspace.
export function comparisonQuantities(input: unknown, visibleIds: string[]) {
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return {};
  const plan = parsed.data;
  const visible = new Set(visibleIds);
  return Object.fromEntries(plan.parts.filter(p=>visible.has(p.id)).map(p=>{
    const amount = quantity(plan,p);
    const unit = p.basis === "Running foot" ? "ft" : p.basis === "Running metre" ? "m" : "pcs";
    return [p.id,amount ? amount+" "+unit : "Reference only"];
  }));
}

export function plannedProducts<T extends {id:string}>(products:T[],plan:Plan) {
  const reference = new Set(plan.parts.filter(p=>p.basis==="Reference only").map(p=>p.id));
  return products.filter(product=>!reference.has(product.id));
}

export function roomRailStyle(plan:Plan, original:Plan) {
  const style = plan.system==="Glass with base profile" ? 4 : plan.system==="Glass with posts" ? 3 :
    plan.system==="Metal bars" ? 1 : null;
  if (style===null || plan.mount==="Wall mount" || plan.location!==original.location ||
    plan.heightMm && (+plan.heightMm<1000 || +plan.heightMm>1350) ||
    plan.frameMm && (+plan.frameMm<15 || +plan.frameMm>75) ||
    plan.transparency && +plan.transparency>95 || plan.glassMm && +plan.glassMm!==14 ||
    plan.bayMm && +plan.bayMm!==1100 || plan.runs.length!==original.runs.length || !planSchema.safeParse(plan).success) return null;
  const factor = {m:1,ft:0.3048,mm:0.001}[plan.unit];
  if (plan.runs.some((r,i)=> +r.rise || +r.opening || r.turn!==original.runs[i].turn || r.label!==original.runs[i].label ||
    Math.abs(+r.length*factor - +original.runs[i].length)>0.0001)) return null;
  return {style, mount:plan.mount==="Undecided" ? null : plan.mount==="Face mount" ? 1 : 0};
}

// Compatibility for workspaces created before sessions.railing_plan. Each row
// carries just its own part, so deleting a selection cannot leave a stale line.
const marker = "[vizora-railing-v1]";
type StoredRow = {product_id:string; sales_note?:string|null};
export function storedPart(plan:Plan, part:Part) {
  return marker + JSON.stringify({...plan,parts:[part]}) + "\n";
}
export function splitPlanNote(note:string) {
  const end = note.indexOf("\n");
  if (note.startsWith("[vizora-kitchen-v1]") && end>0)
    return {plan:null,prefix:note.slice(0,end+1),text:note.slice(end+1)};
  if (note.startsWith(marker) && end>0) {
    try {
      const plan = planSchema.parse(JSON.parse(note.slice(marker.length,end)));
      if (plan.parts.length===1)
        return {plan,prefix:note.slice(0,end+1),text:note.slice(end+1)};
    } catch { /* Ordinary notes are never interpreted as measurements. */ }
  }
  return {plan:null,prefix:"",text:note};
}
export function restorePlan(rows:StoredRow[]) {
  let geometry:string|undefined;
  let result:Plan|undefined;
  for (const row of rows) {
    const {plan} = splitPlanNote(row.sales_note ?? "");
    if (!plan) continue;
    const part = plan.parts[0];
    const shape = JSON.stringify({...plan,parts:[]});
    if (row.product_id!==part.id || (geometry && geometry!==shape)) return null;
    geometry = shape;
    result ??= {...plan,parts:[]};
    result.parts.push(part);
  }
  return result ? planSchema.safeParse(result).data ?? null : null;
}
export function amendedNote(previous:string,text:string) {
  if (text.startsWith(marker)||text.startsWith("[vizora-kitchen-v1]")) throw Error("This prefix is reserved for measurements.");
  const {prefix} = splitPlanNote(previous);
  if (prefix.length + text.length > 4000) throw Error("Shorten the note to "+(4000-prefix.length)+" characters to keep the measurements.");
  return prefix+text;
}

export type RailView = Pick<Plan, "runs" | "unit" | "system" | "mount" | "heightMm" | "frameMm" | "bayMm" | "glassMm" | "transparency">;

// Distances are measured on the incline. Keep posts vertical while the top
// and bottom edges follow the slope. Do not infer corners from run order.
export function projectedRun(run: Plan["runs"][number], unit: Plan["unit"]) {
  const scale = {m:1, ft:0.3048, mm:0.001}[unit];
  const width = +run.length * scale, rise = +run.rise * scale;
  const length = Math.hypot(width, rise);
  const gap = +run.opening * scale;
  const start = run.offset ? +run.offset * scale : (length - gap) / 2;
  const spans = gap ? [[0,start],[start+gap,length]] : [[0,length]];
  return {width, rise, length, gap, spans:spans.filter(([a,b])=>b-a>1e-10).map(([a,b])=>({
    x:width*a/length, y:rise*a/length, dx:width*(b-a)/length, dy:rise*(b-a)/length,
  }))};
}

export function turnLabel(value:string) {
  return +value === 0 ? "straight" : Math.abs(+value)+"° "+(+value>0?"left":"right");
}

export function connectedRuns(plan:RailView) {
  let x=0, y=0, z=0, angle=0;
  if (plan.runs.some((run,i)=>i>0 && !run.turn)) return [];
  return plan.runs.map((run,i)=>{
    if (i) angle+=Number(run.turn)*Math.PI/180;
    const segment=projectedRun(run,plan.unit);
    const result={...segment,x,y,z,angle};
    x+=segment.width*Math.cos(angle);
    z-=segment.width*Math.sin(angle);
    y+=segment.rise;
    return result;
  });
}
