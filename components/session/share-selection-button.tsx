"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export function ShareSelectionButton({ path, preview = false, compactOnMobile = false }: { path?: string; preview?: boolean; compactOnMobile?: boolean }) {
  const [url, setUrl] = useState("");
  const [feedback, setFeedback] = useState("");

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback("Link copied.");
    } catch {
      setFeedback("Select and copy the link manually.");
    }
  }

  return (
    <Dialog onOpenChange={(open) => {
      if (open) setUrl(path ? new URL(path, window.location.origin).href : window.location.href);
      setFeedback("");
    }}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={compactOnMobile ? "Share selection" : undefined}
          className={compactOnMobile ? "size-11 shrink-0 p-0 min-[481px]:h-auto min-[481px]:w-auto min-[481px]:px-3 min-[481px]:py-2" : "shrink-0 px-3"}
        >
          <Share2 size={16} aria-hidden="true" />
          <span className={compactOnMobile ? "hidden min-[481px]:inline" : undefined}>{preview ? "Share for review" : "Share"}</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share selection</DialogTitle>
          <DialogDescription>
            {preview
              ? "This sample link opens the finishes and choices you’ve selected so far."
              : "Send this link to someone who can help you choose."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 p-(--vizora-dialog-padding)">
          <Input
            aria-label="Selection link"
            value={url}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ink" onClick={() => void copyLink()}>Copy link</Button>
            {preview && (
              <Button variant="outline" asChild>
                <a href={path} target="_blank" rel="noreferrer">Open customer preview</a>
              </Button>
            )}
          </div>
          <p role="status" className="text-detail text-body empty:sr-only">{feedback}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
