import sharp from "sharp";
import { fail, ok, parseRouteError, setupRequired } from "@/lib/api";
import { requireVendor } from "@/lib/supabase/auth";
import {
  getPublicUrl,
  isSupabaseConfigured,
  signStorageObjects,
} from "@/lib/supabase/server";

export const runtime = "nodejs";

function safeFileName(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return setupRequired();

  try {
    const { client, vendor } = await requireVendor();
    const formData = await request.formData();
    const file = formData.get("file");
    const kind = String(formData.get("kind") ?? "asset");

    if (!/^[a-z0-9-]+$/.test(kind)) return fail("Invalid asset kind", 422);
    if (!(file instanceof File)) return fail("File is required", 422);

    if (kind === "logo" && (file.size === 0 || file.size > 5 * 1024 * 1024)) {
      return fail("Choose a logo image under 5 MB.", 422);
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    if (kind === "logo") {
      const details = await sharp(bytes, { limitInputPixels: 25_000_000 }).metadata().catch(() => null);
      const formats = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
      const detected = formats[details?.format as keyof typeof formats];
      if (!detected || detected !== file.type) return fail("Choose a JPG, PNG, WebP or GIF logo.", 422);
    }

    const path = `${vendor.id}/${kind}/${Date.now()}-${safeFileName(
      file.name || "catalog-asset.jpg",
    )}`;
    const { error: uploadError } = await client.storage
      .from("catalog-assets")
      .upload(path, bytes, {
        contentType: file.type || "image/jpeg",
        upsert: true,
      });

    if (uploadError) throw new Error(uploadError.message);

    const publicUrl = getPublicUrl("catalog-assets", path);

    if (kind === "logo") {
      const { error } = await client
        .from("vendors")
        .update({
          logo_path: path,
          logo_url: publicUrl,
        })
        .eq("id", vendor.id);
      if (error) throw new Error(error.message);
    }

    const urls = await signStorageObjects(client, "catalog-assets", vendor.id, [path]);
    return ok({ path, publicUrl: urls.get(path) ?? "" });
  } catch (error) {
    return parseRouteError(error);
  }
}
