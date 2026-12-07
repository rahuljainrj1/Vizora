import { fail, ok } from "@/lib/api";
import { sessionEventSchema } from "@/lib/schemas/session";
import { hasTrustedOrigin, VendorAccessError } from "@/lib/supabase/auth";
import { getPublicSessionSelection, recordCustomerSessionEvent } from "@/lib/supabase/data";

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
    return ok(await getPublicSessionSelection((await params).id), { headers });
  } catch (error) {
    return publicError(error);
  }
}

export async function POST(request: Request, { params }: RouteContext<"/api/session/[id]/events">) {
  if (!hasTrustedOrigin(request)) return publicError(new VendorAccessError("Request origin is not allowed.", 403));

  try {
    const input = sessionEventSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) throw new VendorAccessError("Invalid customer action.", 422);
    return ok(await recordCustomerSessionEvent((await params).id, input.data), { headers });
  } catch (error) {
    return publicError(error);
  }
}
