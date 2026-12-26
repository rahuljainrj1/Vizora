import { z } from "zod";
import { revalidatePath } from "next/cache";
import { fail, ok, parseRouteError } from "@/lib/api";
import { requireWorkspaceMember, VendorAccessError } from "@/lib/supabase/auth";

const schema = z.object({
  action: z.enum(["share", "revoke", "revise"]),
  version: z.number().int().positive(),
  documentId: z.uuid().optional(),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string; estimateId: string }> }) {
  try {
    const { client, vendor } = await requireWorkspaceMember();
    const { id, estimateId } = await params;
    const body = schema.parse(await request.json().catch(() => null));
    const { data, error } = await client.rpc("manage_estimate_link", {
      p_vendor: vendor.id, p_session: z.uuid().parse(id), p_estimate: z.uuid().parse(estimateId),
      p_version: body.version, p_action: body.action, p_document: body.documentId ?? null,
    });
    if (error?.code === "PT404") return fail("Estimate unavailable.", 404);
    if (error?.code === "PT409" || error?.code === "23505") {
      return fail("Check that the session is published and you’re using the latest saved revision and PDF. Refresh before retrying.", 409);
    }
    if (error) return fail("Could not update the estimate link. Try again.", 503);
    revalidatePath("/dashboard");
    revalidatePath("/estimates");
    revalidatePath("/sessions/" + id + "/estimates/" + estimateId);
    return ok(data, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof VendorAccessError || error instanceof z.ZodError) return parseRouteError(error);
    return fail("Estimate service unavailable.", 503);
  }
}
