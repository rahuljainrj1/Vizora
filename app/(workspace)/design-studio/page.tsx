import type { Metadata } from "next";
import { WorkspacePage } from "@/components/app/workspace-page";
import { DesignLibrary } from "@/components/design-studio/design-library";
import { requireVendorPage } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Design Studio" };

export default async function DesignStudioPage() {
  const { vendor } = await requireVendorPage();

  return (
    <WorkspacePage title="Design Studio">
      <DesignLibrary workspaceId={vendor.id} heading="Design Studio" />
    </WorkspacePage>
  );
}
