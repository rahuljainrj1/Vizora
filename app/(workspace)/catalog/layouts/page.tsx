import { WorkspacePage } from "@/components/app/workspace-page";
import { CatalogLayoutGallery } from "@/components/catalog/catalog-layout-gallery";

export default function CatalogLayoutsPage() {
  return (
    <WorkspacePage title="Premium product layouts">
      <CatalogLayoutGallery />
    </WorkspacePage>
  );
}
