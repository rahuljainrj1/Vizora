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

export function ShareSelectionButton({ path, preview = false }: { path?: string; preview?: boolean }) {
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
        <Button type="button" variant="outline" className="shrink-0 rounded-md border-hairline-strong px-3">
          <Share2 size={16} aria-hidden="true" />
          {preview ? "Share for review" : "Share"}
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
        <div className="grid gap-3 p-5">
          <Input
            aria-label="Selection link"
            className="rounded-md border-hairline-strong"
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
          <p role="status" className="text-detail text-body">{feedback}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
