import { parseRouteError } from "@/lib/api";
import { downloadEstimateDocument } from "@/lib/estimates/document-service";
import { idSchema } from "@/lib/estimates/service";
import { requireWorkspaceMember } from "@/lib/supabase/auth";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; estimateId: string; documentId: string }> }) {
  try {
    const context = await requireWorkspaceMember();
    const { id, estimateId, documentId } = await params;
    return await downloadEstimateDocument(context, idSchema.parse(id), idSchema.parse(estimateId), idSchema.parse(documentId));
  } catch (error) {
    return parseRouteError(error);
  }
}
