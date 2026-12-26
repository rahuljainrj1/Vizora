import { fail, ok, parseRouteError } from "@/lib/api";
import { saveSetup, setupAction } from "@/lib/onboarding/server";
import { hasTrustedOrigin, requireVendor } from "@/lib/supabase/auth";

export async function PATCH(request: Request) {
  if (!hasTrustedOrigin(request)) return fail("Request origin is not allowed.", 403);
  try {
    const started = performance.now();
    const context = await requireVendor();
    const input = setupAction.parse(await request.json());
    const state = await saveSetup(context, input);
    return ok(state, { headers: { "Server-Timing": `setup_${input.action};dur=${Math.round(performance.now() - started)}` } });
  } catch (error) {
    return parseRouteError(error);
  }
}
