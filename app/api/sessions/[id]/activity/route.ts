import { ok, parseRouteError } from "@/lib/api";
import { requireWorkspaceMember } from "@/lib/supabase/auth";
import { getCustomerSessionActivity } from "@/lib/supabase/data";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const context = await requireWorkspaceMember();
    return ok(await getCustomerSessionActivity(context, (await params).id));
  } catch (error) {
    return parseRouteError(error);
  }
}
