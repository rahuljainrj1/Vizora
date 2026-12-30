import { listEstimateDocuments } from "@/lib/estimates/document-service";
import { getSelectionSource } from "@/lib/estimates/selection-source";
import { notFound } from "next/navigation";
import { EstimateWorksheet } from "@/components/sessions/estimate-worksheet";
import { getEstimate, getEstimateLibrary, idSchema } from "@/lib/estimates/service";
import { requireWorkspaceMemberPage } from "@/lib/supabase/auth";

export default async function EstimatePage({ params }: { params: Promise<{ id: string; estimateId: string }> }) {
  const { id, estimateId } = await params;
  if (!idSchema.safeParse(id).success || !idSchema.safeParse(estimateId).success) notFound();
  const context = await requireWorkspaceMemberPage();
  const pending = getEstimate(context, id, estimateId);
  const [estimate, source, library, documents, previous] = await Promise.all([
    pending, getSelectionSource(context,id), getEstimateLibrary(context),
    pending.then(row=>row?listEstimateDocuments(context,row.id):[]),
    pending.then(row=>row?.revised_from?getEstimate(context,id,row.revised_from):null),
  ]);
  if (!estimate || !source) notFound();
  const { session } = source;
  const names = new Map(library.map(({ id, name }) => [id, name]));
  const notes = source.notes.flatMap(({ id, metadata, product_id }) => {
    if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return [];
    return typeof metadata.note === "string" && metadata.note.trim()
      ? [{ id, text: metadata.note, product: product_id ? names.get(product_id) : undefined }]
      : [];
  });
  return (
    <EstimateWorksheet
      key={estimate.id + estimate.status + Boolean(estimate.quote_token)}
      estimate={estimate}
      vendorId={context.vendor.id}
      revisionNote={previous?.change_request}
      session={{ title: session.title, customerName: session.customer_name, status: session.status }}
      library={library}
      notes={notes}
      documents={documents}
    />
  );
}
