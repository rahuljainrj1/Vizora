import { redirect } from "next/navigation";
import { WorkspacePage } from "@/components/app/workspace-page";
import { CatalogueWorkspace } from "@/components/catalogue/catalogue-workspace";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  if (tab === "review") redirect("/catalogue?tab=review");

  return (
    <WorkspacePage title="Products">
      <CatalogueWorkspace initialTab="products" />
    </WorkspacePage>
  );
}
