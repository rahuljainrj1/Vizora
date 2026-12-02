import { WorkspacePage } from "@/components/app/workspace-page";
import { CatalogLibrary } from "@/components/catalog/catalog-library";
import { CatalogueWorkspace } from "@/components/catalogue/catalogue-workspace";

export default async function CataloguePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const imports = tab === "documents" || tab === "review";

  return (
    <WorkspacePage title="Catalogue">
      {imports ? <CatalogueWorkspace initialTab="documents" /> : <CatalogLibrary />}
    </WorkspacePage>
  );
}
