import { fail, ok, parseRouteError } from "@/lib/api";
import { getEstimate, idSchema, saveEstimate } from "@/lib/estimates/service";
import { requireWorkspaceMember } from "@/lib/supabase/auth";

type Route = { params: Promise<{ id: string; estimateId: string }> };

export async function GET(_request: Request, { params }: Route) {
  try {
    const context = await requireWorkspaceMember();
    const { id, estimateId } = await params;
    const estimate = await getEstimate(context, idSchema.parse(id), idSchema.parse(estimateId));
    return estimate ? ok(estimate) : fail("Estimate not found.", 404);
  } catch (error) {
    return parseRouteError(error);
  }
}

export async function PUT(request: Request, { params }: Route) {
  try {
    const context = await requireWorkspaceMember();
    const { id, estimateId } = await params;
    return ok(await saveEstimate(context, idSchema.parse(id), idSchema.parse(estimateId), await request.json().catch(() => null)));
  } catch (error) {
    return parseRouteError(error);
  }
}
