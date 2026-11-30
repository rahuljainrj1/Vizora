import { WorkspacePage } from "@/components/app/workspace-page";
import { CatalogueWorkspace } from "@/components/catalogue/catalogue-workspace";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  return (
    <WorkspacePage
      eyebrow="Workspace"
      title="Product Catalogue"
      description="Manage your showroom's products, finishes and materials in one place."
    >
      <CatalogueWorkspace initialTab={tab === "review" ? "review" : "products"} />
    </WorkspacePage>
  );
}
