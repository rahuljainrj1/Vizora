import { fail, ok, parseRouteError } from "@/lib/api";
import { getReconciliation, reconcileEstimate } from "@/lib/estimates/reconciliation";
import { idSchema } from "@/lib/estimates/service";
import { hasTrustedOrigin, requireWorkspaceMember } from "@/lib/supabase/auth";

type Route = { params: Promise<{ id: string; estimateId: string }> };

export async function GET(_request: Request, { params }: Route) {
  try {
    const context = await requireWorkspaceMember();
    const { id, estimateId } = await params;
    return ok(await getReconciliation(context, idSchema.parse(id), idSchema.parse(estimateId)));
  } catch (error) {
    return parseRouteError(error);
  }
}

export async function POST(request: Request, { params }: Route) {
  if (!hasTrustedOrigin(request)) return fail("Untrusted request origin.", 403);
  try {
    const context = await requireWorkspaceMember();
    const { id, estimateId } = await params;
    return ok(await reconcileEstimate(context, idSchema.parse(id), idSchema.parse(estimateId), await request.json().catch(() => null)));
  } catch (error) {
    return parseRouteError(error);
  }
}
