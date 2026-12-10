import { BackToSetup } from "@/components/onboarding/back-to-setup";
import { WorkspacePage } from "@/components/app/workspace-page";
import { ProductDashboard } from "@/components/products/product-dashboard";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ add?: string; setup?: string }> }) {
  const { add, setup } = await searchParams;
  return (
    <WorkspacePage title="Manage Products">
      {setup === "1" && <BackToSetup step="catalogue" />}
      <ProductDashboard initialAdd={add === "1"} />
    </WorkspacePage>
  );
}
