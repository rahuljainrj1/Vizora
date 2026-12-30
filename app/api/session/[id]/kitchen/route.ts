import { publicKitchen } from "@/lib/session/public-kitchen";
import { readPublicSession } from "@/lib/supabase/data";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { readKitchen } from "@/lib/session/kitchen-snapshot";
import { clientAddress, consumePublicSessionLimit, rateLimitedResponse } from "@/lib/session/public-rate-limit";
import { checked } from "@/lib/catalogue/service";
import { ok } from "@/lib/api";

const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
  try{
    const token=(await params).id;
    const rate=await consumePublicSessionLimit(token.slice(0,128),clientAddress(request.headers),"read");
    if(!rate.allowed)return rateLimitedResponse(rate.retryAfter);
    const client=getSupabaseAdmin();
    const session=await readPublicSession(client,token);
    if(!session)return ok(null,{headers,status:404});
    const rows=checked(await client.from("session_products").select("product_id,sales_note")
      .eq("vendor_id",session.vendor_id).eq("session_id",session.id));
    const plan=readKitchen(rows??[]);
    if(!plan)return ok(null,{headers,status:404});
    return ok(await publicKitchen(token,session,plan),{headers});
  }catch{return ok(null,{headers,status:503});}
}
