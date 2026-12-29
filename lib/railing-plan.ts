import { z } from "zod";
import type { EstimateLine } from "./estimates/calculation";

export const locations = ["Balcony", "Terrace", "Staircase", "Indoor", "Other"] as const;
export const systems = ["Glass with base profile", "Glass with posts", "Metal bars", "Handrail only", "Custom"] as const;
export const bases = ["Running foot", "Running metre", "Per run", "Exposed ends", "Corners", "Manual count", "Reference only"] as const;
const distance = z.string().regex(/^\d{1,6}(\.\d{1,4})?$/);
const count = z.string().regex(/^\d{1,4}$/);
const run = z.object({
  label: z.string().trim().min(1).max(40), length: distance, rise: distance, opening: distance,
}).refine(r => +r.length > 0 && Math.hypot(+r.length, +r.rise) > +r.opening, "Opening must be shorter than the run.");
const component = z.object({
  id: z.uuid(), basis: z.enum(bases), count, variant: z.union([z.uuid(), z.literal("")]),
});
export const planSchema = z.object({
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
    ...plan.runs.map(r => r.label + ": " + r.length + " " + plan.unit + " horizontal, rise " + r.rise + " " + plan.unit + ", opening " + r.opening + " " + plan.unit),
    `Net ${+total.metres.toFixed(4)} m / ${+total.feet.toFixed(4)} ft · ${plan.ends} ends · ${plan.corners} corners`,
    ...(part ? [part.basis + (quantity(plan,part) ? ": " + quantity(plan,part) : "")] : []),
  ].join("\n");
}

export function measuredLine(line: EstimateLine, plan: Plan, part: Part): EstimateLine {
  if (part.basis === "Reference only") return line;
  const unit = part.basis === "Running foot" || part.basis === "Running metre" ? part.basis : "Each";
  return {...line, unit, quantity:quantity(plan,part), unitPrice:unit === line.unit ? line.unitPrice : ""};
}
