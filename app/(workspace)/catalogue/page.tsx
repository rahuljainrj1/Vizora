import { BackToSetup } from "@/components/onboarding/back-to-setup";
import { WorkspacePage } from "@/components/app/workspace-page";
import { CatalogLibrary } from "@/components/catalog/catalog-library";
import { CatalogueWorkspace } from "@/components/catalogue/catalogue-workspace";

export default async function CataloguePage({ searchParams }: { searchParams: Promise<{ tab?: string; setup?: string; upload?: string }> }) {
  const { tab, setup, upload } = await searchParams;
  const imports = tab === "documents" || tab === "review";

  return (
    <WorkspacePage title="Catalogue">
      {setup === "1" && <BackToSetup step="catalogue" />}
      {imports ? <CatalogueWorkspace initialTab="documents" initialUpload={upload === "1"} /> : <CatalogLibrary />}
    </WorkspacePage>
  );
}
