import { WorkspacePage } from "@/components/app/workspace-page";
import { CatalogLayoutGallery } from "@/components/catalog/catalog-layout-gallery";

export default function CatalogLayoutsPage() {
  return (
    <WorkspacePage
      eyebrow="Display system"
      title="Premium product layouts"
      description="Five reusable catalog presentation patterns for fabrication, interior, and architectural product evaluation."
      backHref="/catalog"
      backLabel="Back to catalog"
    >
      <CatalogLayoutGallery />
    </WorkspacePage>
  );
}
