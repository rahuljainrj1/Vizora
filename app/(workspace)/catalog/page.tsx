import { WorkspacePage } from "@/components/app/workspace-page";
import { CatalogLibrary } from "@/components/catalog/catalog-library";

export default function CatalogPage() {
  return (
    <WorkspacePage
      eyebrow="Workspace"
      title="Catalog"
      description="Review saved catalogs, export PDFs, and share customer-ready selections."
    >
      <CatalogLibrary />
    </WorkspacePage>
  );
}
