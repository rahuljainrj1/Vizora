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
    <WorkspacePage title={catalogId ? "Edit catalog" : "Create catalog"}>
      <CatalogBuilder catalogId={catalogId} />
    </WorkspacePage>
  );
}
