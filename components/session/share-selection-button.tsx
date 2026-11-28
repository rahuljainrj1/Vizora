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

export function ShareSelectionButton({ path }: { path?: string }) {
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
          Share
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share selection</DialogTitle>
          <DialogDescription>Send this link to someone who can help you choose.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 p-5">
          <Input
            aria-label="Selection link"
            className="rounded-md border-hairline-strong"
            value={url}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
          <Button type="button" variant="ink" className="justify-self-start" onClick={() => void copyLink()}>Copy link</Button>
          <p role="status" className="text-sm text-body">{feedback}</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
