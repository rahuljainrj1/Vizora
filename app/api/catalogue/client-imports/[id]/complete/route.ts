import { readManifest } from "@/lib/catalogue/read-upload";
import { z } from "zod";
import { requireVendor } from "@/lib/supabase/auth";
import { fail, ok, parseRouteError } from "@/lib/api";
import { checked } from "@/lib/catalogue/service";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (process.env.NEXT_PUBLIC_CATALOGUE_BROWSER !== "1") return fail("Browser imports are disabled.", 404);
    const { client, vendor } = await requireVendor();
    const doc = z.uuid().parse((await params).id);
    const { total, duplicates } = z
      .object({ total: z.int().min(1).max(300), duplicates: z.int().nonnegative().max(45000) })
      .parse(await readManifest(request, 1024));
    const jobId = checked(
      await client.rpc("catalogue_browser_finish", { tenant: vendor.id, doc, total, repeats: duplicates }),
    );
    return ok({ jobId });
  } catch (e) {
    return parseRouteError(e);
  }
}
