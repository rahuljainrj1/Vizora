import { fail, ok } from "@/lib/api";
import { sessionAccessSchema } from "@/lib/schemas/session";
import { hasTrustedOrigin, requireWorkspaceMember, VendorAccessError } from "@/lib/supabase/auth";
import { updateCustomerSessionAccess } from "@/lib/supabase/data";

export async function PATCH(request: Request, { params }: RouteContext<"/api/sessions/[id]/public-access">) {
  if (!hasTrustedOrigin(request)) return fail("Request origin is not allowed.", 403);
  try {
    const context = await requireWorkspaceMember();
    const input = sessionAccessSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return fail("Invalid link action.", 422);
    return ok(await updateCustomerSessionAccess(context, (await params).id, input.data));
  } catch (error) {
    if (error instanceof VendorAccessError) return fail(error.message, error.status);
    return fail("Could not update this link. Try again.", 503);
  }
}
