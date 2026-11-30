import { WorkspacePage } from "@/components/app/workspace-page";
import { CatalogBuilder } from "@/components/catalog/catalog-builder";

type CreateCatalogPageProps = {
  searchParams?: Promise<{
    id?: string | string[];
  }>;
};

export default async function CreateCatalogPage({
  searchParams,
}: CreateCatalogPageProps) {
  const params = await searchParams;
  const idParam = params?.id;
  const catalogId = Array.isArray(idParam) ? idParam[0] : idParam;

  return (
    <WorkspacePage
      eyebrow="Catalog builder"
      title={catalogId ? "Edit catalog" : "Create catalog"}
      description="Choose products, arrange the story, and prepare a customer-ready catalog."
      backHref="/catalog"
      backLabel="Back to catalog"
    >
      <CatalogBuilder catalogId={catalogId} />
    </WorkspacePage>
  );
}
