import { BackToSetup } from "@/components/onboarding/back-to-setup";
import type { Metadata } from "next";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { getMarketingAction } from "@/lib/supabase/marketing";
import { demoSelectionPath, sampleSelection } from "@/components/marketing/sample-selection";
import { getMarketingOrigin } from "@/lib/marketing-url";
import { CollaborativeSessionView } from "@/components/session/collaborative-session-view";

const origin = getMarketingOrigin();

export const metadata: Metadata = {
  title: "Showroom Selection Demo",
  description: "Open a sample kitchen showroom selection. Compare cabinet finishes side by side, save a shortlist, and see what customers receive from Vizora.",
  alternates: origin ? { canonical: new URL(demoSelectionPath, origin) } : undefined,
};

export default async function DemoSelectionPage({
  searchParams,
}: {
  searchParams: Promise<{ finishes?: string | string[]; shortlist?: string | string[]; onboarding?: string }>;
}) {
  const [{ finishes, shortlist, onboarding }, action] = await Promise.all([searchParams, getMarketingAction()]);
  const finishIds = new Set(typeof finishes === "string" ? finishes.split(",") : []);
  const shortlistIds = new Set(typeof shortlist === "string" ? shortlist.split(",") : []);
  const products = sampleSelection.products.filter((product) => finishIds.has(product.id));
  const bundle = products.length > 0
    ? {
        ...sampleSelection,
        products,
        shortlistedProductIds: products.filter((product) => shortlistIds.has(product.id)).map((product) => product.id),
        discussedProductIds: sampleSelection.discussedProductIds.filter((id) => finishIds.has(id)),
      }
    : sampleSelection;
  const demoPath = products.length
    ? `${demoSelectionPath}?${new URLSearchParams({
        finishes: products.map((product) => product.id).join(","),
        shortlist: bundle.shortlistedProductIds.join(","),
      })}`
    : demoSelectionPath;

  return (
    <>
      <MarketingHeader action={action} />
      {onboarding === "1" && <BackToSetup step="demo" label="Return to showroom setup" />}
      <p className="border-b border-hairline bg-surface-soft py-2 text-detail text-body">
        <span className="vizora-page block [--vizora-page-limit:var(--vizora-selection-max)]">Sample selection · Changes stay in this preview</span>
      </p>
      <CollaborativeSessionView key={demoPath} bundle={bundle} demoPath={demoPath} setupDemo={onboarding === "1"} />
    </>
  );
}
