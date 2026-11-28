import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { demoSelectionPath, sampleSelection } from "@/components/marketing/sample-selection";
import { CollaborativeSessionView } from "@/components/session/collaborative-session-view";

export const metadata: Metadata = {
  title: "Try a sample customer selection",
  description: "Compare cabinet finishes and try the Vizora shortlist with a sample showroom selection.",
};

export default function DemoSelectionPage() {
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-white px-4 py-3 text-sm">
        <Link href="/#demo" target="_top" className="inline-flex items-center gap-2 font-semibold text-ink">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to Vizora
        </Link>
        <p className="text-body">Sample selection · Changes stay in this preview</p>
      </header>
      <CollaborativeSessionView bundle={sampleSelection} demoPath={demoSelectionPath} />
    </>
  );
}
