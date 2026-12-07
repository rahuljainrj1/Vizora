"use client";

import { Button } from "@/components/ui/button";

export default function SessionError({ unstable_retry: retry }: { unstable_retry: () => void }) {
  return (
    <main className="mx-auto max-w-lg p-8 text-ink">
      <h1 className="text-2xl font-semibold">Couldn’t load this session</h1>
      <p className="my-3 text-body">Check your connection and try again.</p>
      <Button onClick={retry}>Try again</Button>
    </main>
  );
}
