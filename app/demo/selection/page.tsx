import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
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
  searchParams: Promise<{ finishes?: string | string[]; shortlist?: string | string[] }>;
}) {
  const { finishes, shortlist } = await searchParams;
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
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface-soft px-4 py-2 text-sm">
        <Link href="/#demo" target="_top" className="inline-flex min-h-11 items-center gap-2 font-semibold text-ink hover:underline">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to Vizora
        </Link>
        <p className="text-body">Sample selection · Changes stay in this preview</p>
      </header>
      <CollaborativeSessionView key={demoPath} bundle={bundle} demoPath={demoPath} />
    </>
  );
}
