import { fail, ok } from "@/lib/api";
import { sessionEventSchema } from "@/lib/schemas/session";
import { hasTrustedOrigin, VendorAccessError } from "@/lib/supabase/auth";
import { getPublicSessionSelection, recordCustomerSessionEvent } from "@/lib/supabase/data";
import { clientAddress, consumePublicSessionLimit, rateLimitedResponse } from "@/lib/session/public-rate-limit";

const headers = { "Cache-Control": "private, no-store" };

function publicError(error: unknown) {
  const expected = error instanceof VendorAccessError;
  if (!expected) console.error("Public session request failed", error instanceof Error ? error.name : "Database error");
  const response = fail(expected ? error.message : "The session could not be reached. Try again.", expected ? error.status : 503);
  response.headers.set("Cache-Control", headers["Cache-Control"]);
  return response;
}

export async function GET(_request: Request, { params }: RouteContext<"/api/session/[id]/events">) {
  try {
    const token = (await params).id;
    const rate = await consumePublicSessionLimit(token.slice(0, 128), clientAddress(_request.headers), "read");
    if (!rate.allowed) return rateLimitedResponse(rate.retryAfter);
    return ok(await getPublicSessionSelection(token), { headers });
  } catch (error) {
    return publicError(error);
  }
}

export async function POST(request: Request, { params }: RouteContext<"/api/session/[id]/events">) {
  if (!hasTrustedOrigin(request)) return publicError(new VendorAccessError("Request origin is not allowed.", 403));

  try {
    const token = (await params).id;
    const ip = clientAddress(request.headers);
    const general = await consumePublicSessionLimit(token.slice(0, 128), ip, "write");
    if (!general.allowed) return rateLimitedResponse(general.retryAfter);
    const contentLength = Number(request.headers.get("content-length") ?? 0);
    if (contentLength > 16_384) throw new VendorAccessError("Customer action is too large.", 413);
    const input = sessionEventSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) throw new VendorAccessError("Invalid customer action.", 422);
    if (input.data.eventType === "note_added" || input.data.eventType === "estimate_requested") {
      const rate = await consumePublicSessionLimit(token.slice(0, 128), clientAddress(request.headers), "note");
      if (!rate.allowed) return rateLimitedResponse(rate.retryAfter);
    }
    return ok(await recordCustomerSessionEvent(token, input.data), { headers });
  } catch (error) {
    return publicError(error);
  }
}
