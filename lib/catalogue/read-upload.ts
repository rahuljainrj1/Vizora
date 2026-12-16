import { VendorAccessError } from "@/lib/supabase/auth";

async function readBounded(request: Request, maximum: number) {
  if (Number(request.headers.get("content-length")) > maximum) {
    throw new VendorAccessError("The upload exceeds the file size limit.", 413);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new VendorAccessError("Choose a file to upload.", 422);
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const next = await reader.read();
    if (next.done) break;
    length += next.value.byteLength;
    if (length > maximum) {
      await reader.cancel();
      throw new VendorAccessError("The upload exceeds the file size limit.", 413);
    }
    chunks.push(next.value);
  }
  return Buffer.concat(chunks, length);
}

export async function readManifest(request: Request, limit: number) {
  const bytes = await readBounded(request, limit);
  try {
    return JSON.parse(bytes.toString("utf8")) as unknown;
  } catch {
    throw new VendorAccessError("Invalid import data.", 422);
  }
}

export async function readUpload(request: Request, limit: number) {
  const bytes = await readBounded(request, limit + 64 * 1024);
  try {
    return await new Response(bytes, {
      headers: { "Content-Type": request.headers.get("content-type") ?? "" },
    }).formData();
  } catch {
    throw new VendorAccessError("The upload is incomplete or invalid.", 422);
  }
}
