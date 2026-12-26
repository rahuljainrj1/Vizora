import "server-only";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { Estimate } from "./calculation";

type Quote = Pick<Estimate, "estimate_number" | "revision" | "worksheet" | "totals" | "status" | "version" | "id"> & {
  vendor_id: string;
  quote_document_id: string;
  shared_at: string;
  sessions: { title: string; vendors: { business_name: string } };
};

// Keep the worksheet on the server. Only customer-facing fields are rendered.
export async function getPublicQuote(token: string) {
  if (!z.uuid().safeParse(token).success) return null;
  const { data, error } = await getSupabaseAdmin().from("estimates")
    .select("id,vendor_id,estimate_number,revision,version,status,shared_at,quote_document_id,worksheet,totals,sessions!inner(title,vendors(business_name))")
    .eq("quote_token", token).eq("sessions.status", "active").eq("sessions.public_access", "published")
    .in("status", ["shared","accepted","changes_requested"]).maybeSingle<Quote>();
  if (error) throw new Error("Estimate service unavailable");
  return data;
}
