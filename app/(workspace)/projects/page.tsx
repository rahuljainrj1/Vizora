import type { Metadata } from "next";
import { WorkspacePage } from "@/components/app/workspace-page";
import { DesignLibrary } from "@/components/design-studio/design-library";
import { requireVendorPage } from "@/lib/supabase/auth";

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const { vendor } = await requireVendorPage();

  return (
    <WorkspacePage title="Projects">
      <DesignLibrary workspaceId={vendor.id} />
    </WorkspacePage>
  );
}
