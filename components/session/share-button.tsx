"use client";

import { Button } from "@/components/ui/button";
import { Share2 } from "lucide-react";

export function ShareButton() {
  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: document.title, url });
      return;
    }
    await navigator.clipboard.writeText(url);
  }

  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => void share()}
    >
      <Share2 className="size-4" aria-hidden="true" />
      Share
    </Button>
  );
}
