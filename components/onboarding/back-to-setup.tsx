import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { SetupStep } from "@/lib/onboarding/model";

export function BackToSetup({ step, label = "Back to showroom setup" }: { step: SetupStep; label?: string }) {
  return <div className="border-b border-hairline bg-surface-card px-4 py-2 text-detail text-ink sm:px-6">
    <Link href={`/onboarding?step=${step}`} className="inline-flex min-h-8 items-center gap-2 font-semibold hover:underline">
      <ArrowLeft size={16} aria-hidden /> {label}
    </Link>
  </div>;
}
