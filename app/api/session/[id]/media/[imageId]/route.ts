import { getPublicSessionImage } from "@/lib/supabase/data";
import { clientAddress, consumePublicSessionLimit, rateLimitedResponse } from "@/lib/session/public-rate-limit";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request, { params }: RouteContext<"/api/session/[id]/media/[imageId]">) {
  const { id, imageId } = await params;
  try {
    const rate = await consumePublicSessionLimit(id.slice(0, 128), clientAddress(request.headers), "image");
    if (!rate.allowed) return rateLimitedResponse(rate.retryAfter);
    const image = await getPublicSessionImage(id, imageId);
    if (!image || !/^image\/(jpeg|png|webp|avif|gif)$/.test(image.type)) {
      return new Response(null, { status: 404, headers });
    }
    return new Response(image, { headers: { ...headers, "Content-Type": image.type } });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
