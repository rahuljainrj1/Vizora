import type { Metadata } from "next";
import { DesignEditor } from "@/components/design-studio/design-editor";
import { requireVendorPage } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Kitchen Editor" };

export default async function KitchenEditorPage({ params }: PageProps<"/design-studio/editor/[id]">) {
  const [{ vendor }, { id }] = await Promise.all([requireVendorPage(), params]);

  return <DesignEditor key={`${vendor.id}:${id}`} workspaceId={vendor.id} id={id} />;
}
