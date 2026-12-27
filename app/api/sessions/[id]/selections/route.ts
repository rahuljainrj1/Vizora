import { z } from "zod";
import { fail, ok, parseRouteError } from "@/lib/api";
import { getSelectionSource, saveSalesNote } from "@/lib/estimates/selection-source";
import { getEstimate, idSchema, listEstimates } from "@/lib/estimates/service";
import { hasTrustedOrigin, requireWorkspaceMember } from "@/lib/supabase/auth";

type Route = { params: Promise<{ id: string }> };
const note = z.string().max(4000);
const notesSchema = z.object({
  productId: z.uuid(), salesNote: note.trim(), question: note.trim(), noteVersion: z.number().int().nonnegative().max(2_147_483_646),
});

export async function GET(_request: Request, { params }: Route) {
  try {
    const context = await requireWorkspaceMember();
    const id = idSchema.parse((await params).id);
    const [source, estimates] = await Promise.all([getSelectionSource(context, id), listEstimates(context, id)]);
    if (!source) return fail("Session not found.", 404);
    const latest = estimates[0] ? await getEstimate(context, id, estimates[0].id) : null;
    const included = new Set(latest?.worksheet.lines.map(({ productId }) => productId));
    return ok(source.rows.map((row) => ({ ...row, included: included.has(row.id) })));
  } catch (error) {
    return parseRouteError(error);
  }
}

export async function PUT(request: Request, { params }: Route) {
  if (!hasTrustedOrigin(request)) return fail("Untrusted request origin.", 403);
  try {
    const context = await requireWorkspaceMember();
    const id = idSchema.parse((await params).id);
    const { productId, salesNote, question, noteVersion } = notesSchema.parse(await request.json().catch(() => null));
    await saveSalesNote(context, id, productId, salesNote, question, noteVersion);
    return ok({ saved: true });
  } catch (error) {
    return parseRouteError(error);
  }
}

export async function PATCH(request: Request, { params }: Route) {
  if (!hasTrustedOrigin(request)) return fail("Untrusted request origin.", 403);
  try {
    const { client, vendor } = await requireWorkspaceMember();
    const id = idSchema.parse((await params).id);
    const { productId, recommended } = z.object({ productId: z.uuid(), recommended: z.boolean() })
      .parse(await request.json().catch(() => null));
    const { data, error } = await client.from("session_products").update({ recommended })
      .eq("vendor_id", vendor.id).eq("session_id", id).eq("product_id", productId)
      .eq("recommended", !recommended).select("product_id").maybeSingle();
    if (error) return fail("Couldn’t save the recommendation. Try again.", 503);
    if (!data) return fail("The selection changed. Refresh and try again.", 409);
    return ok({ recommended });
  } catch (error) {
    return parseRouteError(error);
  }
}
