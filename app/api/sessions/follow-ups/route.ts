import { z } from "zod";
import { revalidatePath } from "next/cache";
import { fail, ok, parseRouteError } from "@/lib/api";
import { requireWorkspaceMember, VendorAccessError } from "@/lib/supabase/auth";
import type { Reminder } from "@/lib/follow-ups";
import { readAll } from "@/lib/supabase/read-all";

const headers = { "Cache-Control": "private, no-store" };
const identity = { sessionId: z.uuid(), id: z.uuid(), version: z.number().int().positive() };
const input = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("schedule"), sessionId: z.uuid(), existing: z.object({id:identity.id,version:identity.version}).optional(),
    due: z.iso.datetime(), note: z.string().trim().max(500), through: z.iso.datetime({offset:true}).optional(),
  }),
  z.object({action:z.enum(["done","cancelled"]), ...identity}),
]);

export async function GET() {
  try {
    const { client, vendor } = await requireWorkspaceMember();
    const rows = await readAll<Reminder>(async (from, to) => {
      const result = await client.from("session_follow_ups")
        .select("id,session_id,estimate_id,version,due_at,note,sessions!inner(customer_name,customer_phone,title,assigned_salesperson)")
        .eq("vendor_id", vendor.id).eq("sessions.status","active").is("closed_at",null)
        .order("due_at").order("id").range(from,to).returns<Reminder[]>();
      if (result.error?.code === "PGRST205" || result.error?.code === "42P01") throw new VendorAccessError("Scheduling is not enabled.", 501);
      return result;
    });
    return ok(rows, { headers });
  } catch (error) {
    if (error instanceof VendorAccessError) return parseRouteError(error);
    return fail("Couldn’t load scheduled follow-ups.",503);
  }
}

export async function POST(request: Request) {
  try {
    const { client, vendor } = await requireWorkspaceMember();
    const body = input.parse(await request.json().catch(() => null));
    const row = body.action === "schedule" ? body.existing : body;
    const { error } = await client.rpc("manage_session_follow_up", {
      p_vendor: vendor.id, p_session: body.sessionId, p_id: row?.id ?? null, p_version: row?.version ?? null,
      p_action: body.action, p_due: body.action === "schedule" ? body.due : null,
      p_note: body.action === "schedule" ? body.note : null,
      p_through: body.action === "schedule" ? body.through ?? null : null,
    });
    if (error?.code === "PT409" || error?.code === "PT404") return fail("This follow-up changed. Reopen it to see the latest details.",409);
    if (error?.code === "PT422") return fail("Choose a time in the future.",422);
    if (error) return fail("Couldn’t save the follow-up. Try again.",503);
    revalidatePath("/dashboard");
    revalidatePath("/analytics");
    return ok(true, { headers });
  } catch (error) {
    if (error instanceof VendorAccessError || error instanceof z.ZodError) return parseRouteError(error);
    return fail("Couldn’t save the follow-up.",503);
  }
}
