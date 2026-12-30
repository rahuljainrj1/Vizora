import { getSupabaseAdmin } from "@/lib/supabase/server";
import { catalogueProducts } from "@/lib/catalogue/service";
import { kitchenMaps } from "@/lib/session/kitchen-materials";
import { surfaceRefs } from "@/lib/kitchen-plan";
import type { Estimate } from "@/lib/estimates/calculation";
import type { KitchenPlan } from "@/lib/kitchen-plan";

export async function publicKitchenMaps(token:string,session:{vendor_id:string},plan:KitchenPlan){
    const client=getSupabaseAdmin();
    const productIds=[...new Set(plan.views.flatMap((_,i)=>Object.values(surfaceRefs(plan,i)).map(r=>r.id)))];
    const products=productIds.length?(await catalogueProducts({client,vendor:{id:session.vendor_id,business_category:"Kitchen"}},
      {productIds,sessionMedia:{token,ids:new Set(productIds)},status:"active",studio:true})).products:[];
    return kitchenMaps(plan,products);
}

export async function publicKitchen(token:string,session:{id:string;vendor_id:string},plan:KitchenPlan){
    const client=getSupabaseAdmin();
    const [maps,quote]=await Promise.all([publicKitchenMaps(token,session,plan),
      client.from("estimates").select("estimate_number,revision,worksheet,totals").eq("vendor_id",session.vendor_id)
        .eq("session_id",session.id).in("status",["shared","accepted","changes_requested"]).not("quote_token","is",null)
        .order("shared_at",{ascending:false}).limit(1).maybeSingle<Pick<Estimate,"estimate_number"|"revision"|"worksheet"|"totals">>()
    ]);
    const q=quote.data;
    const cost=q?.totals?.grandTotal?{
      title:q.estimate_number+" · Revision "+q.revision,currency:q.worksheet.pricing.currency,
      lines:q.worksheet.lines.map((l,i)=>({name:l.snapshot?.name??l.name,amount:q.totals.lineTotals[i]})),
      charges:q.totals.additionalCharges,discount:q.totals.discount,tax:q.totals.tax,total:q.totals.grandTotal
    }:null;
    return {maps,cost};
}
