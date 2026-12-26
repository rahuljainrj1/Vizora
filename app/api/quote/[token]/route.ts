import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok } from "@/lib/api";
import { getPublicQuote } from "@/lib/estimates/public-quote";
import { clientAddress, consumePublicSessionLimit, rateLimitedResponse } from "@/lib/session/public-rate-limit";
import { hasTrustedOrigin } from "@/lib/supabase/auth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

type Route = { params: Promise<{ token: string }> };
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const responseSchema = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("accepted") }).strict(),
  z.object({ decision: z.literal("changes_requested"), note: z.string().trim().min(1).max(2000) }).strict(),
]);

export async function POST(request: Request, { params }: Route) {
  if (!hasTrustedOrigin(request)) return fail("Request origin not allowed.", 403);
  const { token } = await params;
  if (!z.uuid().safeParse(token).success) return fail("Estimate unavailable.", 404);
  try {
    const limit = await consumePublicSessionLimit(token, clientAddress(request.headers), "note");
    if (!limit.allowed) return rateLimitedResponse(limit.retryAfter);
    if (Number(request.headers.get("content-length")) > 16384) return fail("Message too long.", 413);
    const parsed = responseSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return fail("Check your response and try again.", 422);
    const response = parsed.data;
    const { data, error } = await getSupabaseAdmin().rpc("respond_to_estimate", {
      p_token: token, p_decision: response.decision,
      p_note: response.decision === "changes_requested" ? response.note : null,
    });
    if (error?.code === "PT409") return fail("Someone already responded. Refresh to see the decision.", 409);
    if (error?.code === "PT404") return fail("This link is closed. Ask the showroom for the latest estimate.", 404);
    if (error || data !== response.decision) return fail("Could not confirm your response. Try again.", 503);
    revalidatePath("/dashboard");
    revalidatePath("/estimates");
    return ok(data, { headers });
  } catch {
    return fail("Could not confirm your response. Try again.", 503);
  }
}

export async function GET(request: Request, { params }: Route) {
  const { token } = await params;
  if (!z.uuid().safeParse(token).success) return fail("Estimate unavailable.", 404);
  try {
    const limit = await consumePublicSessionLimit(token, clientAddress(request.headers), "read");
    if (!limit.allowed) return rateLimitedResponse(limit.retryAfter);
    const quote = await getPublicQuote(token);
    if (!quote) return fail("Estimate unavailable.", 404);
    const client = getSupabaseAdmin();
    const { data: doc, error } = await client.from("estimate_documents").select("storage_path")
      .eq("vendor_id", quote.vendor_id).eq("estimate_id", quote.id).eq("id", quote.quote_document_id)
      .eq("estimate_version", quote.version).eq("status","ready").maybeSingle();
    if (error || !doc) return fail("PDF unavailable.", 404);
    const { data } = await client.storage.from("estimate-documents").download(doc.storage_path);
    if (!data) return fail("Could not download the PDF.", 503);
    return new Response(data, { headers: { ...headers, "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="EST-${quote.estimate_number}-r${quote.revision}.pdf"` } });
  } catch {
    return fail("Could not download the PDF.", 503);
  }
}
