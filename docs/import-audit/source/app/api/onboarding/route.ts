import { fail, ok, parseRouteError } from "@/lib/api";
import { saveSetup, setupAction } from "@/lib/onboarding/server";
import { hasTrustedOrigin, requireVendor } from "@/lib/supabase/auth";

export async function PATCH(request: Request) {
  if (!hasTrustedOrigin(request)) return fail("Request origin is not allowed.", 403);
  try {
    const context = await requireVendor();
    return ok(await saveSetup(context, setupAction.parse(await request.json())));
  } catch (error) {
    return parseRouteError(error);
  }
}
