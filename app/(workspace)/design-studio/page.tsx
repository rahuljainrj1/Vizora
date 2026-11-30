import type { Metadata } from "next";
import { WorkspacePage } from "@/components/app/workspace-page";
import { CreateDesign, DesignLibrary } from "@/components/design-studio/design-library";
import { requireVendorPage } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Design Studio" };

export default async function DesignStudioPage() {
  const { vendor } = await requireVendorPage();

  return (
    <WorkspacePage
      eyebrow="Workspace"
      title="Design Studio"
      description="Create a kitchen layout and explore cabinet, worktop, backsplash, and floor finishes in 3D."
      actions={<CreateDesign workspaceId={vendor.id} />}
    >
      <DesignLibrary workspaceId={vendor.id} />
    </WorkspacePage>
  );
}
