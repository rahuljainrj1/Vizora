import { notFound } from "next/navigation";
import { cache } from "react";
import { VendorAccessError } from "@/lib/supabase/auth";
import { getCollaborativeSessionBundle, getSessionBundle } from "@/lib/supabase/data";

import type { KitchenPlan } from "../kitchen-plan";

export const startCustomerSession = cache((id:string)=>{
  const {promise,resolve}=Promise.withResolvers<KitchenPlan|undefined>();
  const bundle=resolveSession(id,resolve);
  void bundle.then(()=>resolve(undefined),()=>resolve(undefined));
  return {plan:promise,bundle};
});

export const getCustomerSessionBundle = (id:string)=>startCustomerSession(id).bundle;

async function resolveSession(id:string,onPlan:(plan:KitchenPlan|undefined)=>void){
  const collaborative = await getCollaborativeSessionBundle(id,true,onPlan);
  if (collaborative) return { kind: "collaborative" as const, bundle: collaborative };

  try {
    return { kind: "readonly" as const, bundle: await getSessionBundle(id) };
  } catch (error) {
    if (error instanceof VendorAccessError && error.status === 404) notFound();
    throw error;
  }
}
