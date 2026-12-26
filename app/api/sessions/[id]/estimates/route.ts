import { ok, parseRouteError } from "@/lib/api";
import { createEstimate, createSchema, idSchema, listEstimates } from "@/lib/estimates/service";
import { requireWorkspaceMember } from "@/lib/supabase/auth";

type Route = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Route) {
  try {
    return ok(await listEstimates(await requireWorkspaceMember(), idSchema.parse((await params).id)));
  } catch (error) {
    return parseRouteError(error);
  }
}

export async function POST(request: Request, { params }: Route) {
  try {
    const context = await requireWorkspaceMember();
    const id = idSchema.parse((await params).id);
    const { revision, requestId } = createSchema.parse(await request.json().catch(() => null));
    return ok(await createEstimate(context, id, revision, requestId));
  } catch (error) {
    return parseRouteError(error);
  }
}
