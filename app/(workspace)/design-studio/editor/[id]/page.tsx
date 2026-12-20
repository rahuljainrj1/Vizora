import type { Metadata } from "next";
import { DesignEditor } from "@/components/design-studio/design-editor";
import { requireVendorPage } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Kitchen Editor" };

export default async function KitchenEditorPage({ params, searchParams }: PageProps<"/design-studio/editor/[id]">) {
  const [{ vendor }, { id }, query] = await Promise.all([requireVendorPage(), params, searchParams]);

  return <DesignEditor present={query.edit !== "1"} key={`${vendor.id}:${id}`} workspaceId={vendor.id} id={id} />;
}
