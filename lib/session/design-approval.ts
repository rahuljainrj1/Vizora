import { kitchenAmount, kitchenPlanSchema } from "../kitchen-plan";
import { finishSwatch } from "../rail-appearance";
import { createHash } from "node:crypto";
import { planSchema, planNote, quantity } from "../railing-plan";
import type { CollaborativeSessionBundle, SessionEvent, SharedProduct } from "../types";

type Event = Pick<SessionEvent, "event_type" | "metadata">;
type Item = Pick<SharedProduct, "id" | "name" | "sku" | "finish_color">;
type Finish = { id: string; product_id: string; label: string; finish_color?:string|null };

// Only changes to the choices invalidate approval. Viewing, comparing and
// adding discussion notes do not change the approved design.
export function lastApproval(events: Event[]) {
  const last = events.findLast(e => e.event_type === "product_decision" || e.event_type === "product_shortlisted");
  const meta = last?.metadata;
  if (last?.event_type !== "product_decision" || !meta || typeof meta !== "object" || Array.isArray(meta)) return;
  const approval = meta.decision === "confirmed" && meta.designApproval;
  if (!approval || typeof approval !== "object" || Array.isArray(approval)) return;
  if (typeof approval.version === "string" && typeof approval.at === "string") {
    return { version: approval.version, at: approval.at };
  }
}

export function designReview(raw: unknown, products: Item[], finishes: Finish[], sessionId: string) {
  const kitchen=kitchenPlanSchema.safeParse(raw).data;
  if(kitchen){
    if(kitchen.parts.length!==products.length)return;
    const lines:Array<Omit<Item,"finish_color"> & {finish:string;basis:string;quantity:string}>=[];
    for(const part of kitchen.parts){
      const product=products.find(p=>p.id===part.id);
      if(!product)return;
      const ref=Object.values(kitchen.views[0].refs).find(r=>r.id===part.id&&r.variant);
      const option=finishes.find(f=>f.id===ref?.variant&&f.product_id===part.id);
      if(ref?.variant&&!option)return;
      const finish=(option?.label??product.finish_color??"").split(/\b(?:INR|USD|EUR|GBP|Rs\.?)\s*\d|[₹$€£]/i)[0].trim();
      lines.push({id:part.id,name:product.name,sku:product.sku,finish,basis:part.unit,quantity:kitchenAmount(part)});
    }
    const version=createHash("sha256").update(JSON.stringify({sessionId,kitchen:{...kitchen,posters:undefined},lines})).digest("hex");
    return {version,kitchen,lines,measurements:kitchen.parts.map((p,i)=>p.role+" · "+lines[i].name+" · "+p.quantity+(p.depth?" × "+p.depth:"")+" "+p.unit+(p.waste?" + "+p.waste+"% waste = "+kitchenAmount(p)+" "+p.unit:"")).join("\n")+(kitchen.installation?"\nInstallation included":"")};
  }
  const plan = planSchema.safeParse(raw).data;
  if (!plan?.parts.length || plan.parts.length !== products.length) return;
  const parts = [...plan.parts].sort((a,b) => a.id.localeCompare(b.id));
  const lines = [];
  for (const part of parts) {
    const product = products.find(p => p.id === part.id);
    if (!product) return;
    const option = finishes.find(f => f.id === part.variant && f.product_id === part.id);
    if (part.variant && !option) return;
    // Catalogue labels can include private supplier rates.
    const label = (option?.label ?? product.finish_color ?? "").trim();
    const finish = label.split(/\b(?:INR|USD|EUR|GBP|Rs\.?)\s*\d|[₹$€£]/i)[0].trim();
    lines.push({
      id: product.id, name: product.name, sku: product.sku, finish,
      swatch: finishSwatch(option?.finish_color ?? product.finish_color),
      basis: part.basis, quantity: quantity(plan, part),
    });
  }
  const version = createHash("sha256").update(JSON.stringify({ sessionId, plan: {...plan, parts}, lines })).digest("hex");
  const { runs, unit, system, mount, heightMm, frameMm, bayMm, glassMm, transparency } = plan;
  return { version, measurements: planNote(plan), lines, geometry: { runs, unit, system, mount, heightMm, frameMm, bayMm, glassMm, transparency } };
}

export type DesignReview = NonNullable<ReturnType<typeof designReview>>;
export function fullyConfirmed(design: DesignReview, decisions: Record<string,string>, shortlist: string[]) {
  return design.lines.every(line => shortlist.includes(line.id) && decisions[line.id] === "confirmed");
}

export function approvalAction(bundle: CollaborativeSessionBundle, version: unknown, expected?: number) {
  const design = bundle.design;
  if (!design || !bundle.canRequestEstimate || version !== design.version ||
      !fullyConfirmed(design, bundle.decisionsByProduct ?? {}, bundle.shortlistedProductIds)) return "stale";
  if (bundle.designApproval?.version === design.version) return "saved";
  return expected === bundle.selectionVersion ? "approve" : "stale";
}
