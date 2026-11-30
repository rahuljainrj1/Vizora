import { WorkspacePage } from "@/components/app/workspace-page";
import { ProductDashboard } from "@/components/products/product-dashboard";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ add?: string }> }) {
  const { add } = await searchParams;
  return (
    <WorkspacePage
      eyebrow="Workspace"
      title="Manage Products"
      backHref="/products"
      backLabel="Catalogue"
      description="Manage showroom SKUs, materials, finishes, and product imagery."
    >
      <ProductDashboard initialAdd={add === "1"} />
    </WorkspacePage>
  );
}
