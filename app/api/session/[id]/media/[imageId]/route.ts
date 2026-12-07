import { getPublicSessionImage } from "@/lib/supabase/data";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(_request: Request, { params }: RouteContext<"/api/session/[id]/media/[imageId]">) {
  const { id, imageId } = await params;
  try {
    const image = await getPublicSessionImage(id, imageId);
    if (!image || !/^image\/(jpeg|png|webp|avif|gif)$/.test(image.type)) {
      return new Response(null, { status: 404, headers });
    }
    return new Response(image, { headers: { ...headers, "Content-Type": image.type } });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
