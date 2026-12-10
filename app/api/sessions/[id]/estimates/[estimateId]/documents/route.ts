import { z } from "zod";
import { ok, parseRouteError } from "@/lib/api";
import { generateEstimateDocument } from "@/lib/estimates/document-service";
import { idSchema } from "@/lib/estimates/service";
import { requireWorkspaceMember } from "@/lib/supabase/auth";

export const runtime = "nodejs";
const generation = z.object({ version: z.number().int().positive() });

export async function POST(request: Request, { params }: { params: Promise<{ id: string; estimateId: string }> }) {
  try {
    const context = await requireWorkspaceMember();
    const { id, estimateId } = await params;
    const { version } = generation.parse(await request.json().catch(() => null));
    return ok(await generateEstimateDocument(context, idSchema.parse(id), idSchema.parse(estimateId), version), { status: 201 });
  } catch (error) {
    return parseRouteError(error);
  }
}
