"use client";

import { Button } from "@/components/ui/button";

export default function OnboardingError({ unstable_retry: retry }: { unstable_retry: () => void }) {
  return <section className="mx-auto grid max-w-xl gap-3 px-4 py-12">
    <h1 className="text-h1 font-semibold tracking-tight">Couldn’t load showroom setup</h1>
    <p className="text-detail text-body">Check your connection and try again. Saved progress will be here when you return.</p>
    <Button className="justify-self-start" onClick={retry}>Try again</Button>
  </section>;
}
