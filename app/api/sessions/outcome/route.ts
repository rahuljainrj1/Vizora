import { z } from "zod";
import { revalidatePath } from "next/cache";
import { fail, ok, parseRouteError } from "@/lib/api";
import { requireWorkspaceMember, VendorAccessError } from "@/lib/supabase/auth";
import { currencies, lossReasons, normalizeAmount } from "@/lib/sale";

const base = { sessionId: z.uuid(), version: z.number().int().nonnegative() };
const schema = z.discriminatedUnion("result", [
  z.object({ ...base, result: z.literal("won"), amount: z.string().transform(normalizeAmount), currency: z.enum(currencies) }),
  z.object({ ...base, result: z.literal("lost"), reason: z.enum(lossReasons) }),
  z.object({ ...base, result: z.literal("open") }),
]);

export async function POST(request: Request) {
  try {
    const { client, vendor } = await requireWorkspaceMember();
    const input = schema.parse(await request.json().catch(() => null));
    if (input.result === "won" && !input.amount) return fail("Enter a positive order value with up to two decimal places.", 422);
    const { error } = await client.rpc("record_sale_outcome", {
      p_vendor: vendor.id, p_session: input.sessionId, p_version: input.version, p_result: input.result,
      p_amount: input.result === "won" ? input.amount : null,
      p_currency: input.result === "won" ? input.currency : null,
      p_reason: input.result === "lost" ? input.reason : null,
    });
    if (error?.code === "PT409" || error?.code === "PT404") return fail("This session changed. Close the form and review the latest outcome.", 409);
    if (error) return fail("Couldn’t save the outcome. Try again.", 503);
    revalidatePath("/dashboard");
    revalidatePath("/analytics");
    revalidatePath("/sessions");
    return ok(true);
  } catch (error) {
    if (error instanceof VendorAccessError || error instanceof z.ZodError) return parseRouteError(error);
    return fail("Couldn’t save the outcome.", 503);
  }
}
