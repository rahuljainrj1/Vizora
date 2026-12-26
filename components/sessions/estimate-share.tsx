"use client";

import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queries";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { workspaceFetch } from "@/lib/client-api";
import type { Estimate } from "@/lib/estimates/calculation";

type Action = "share" | "revise" | "revoke";

export function EstimateShare({ estimate, vendorId, documentId, blocked, onBusy }: {
  estimate: Estimate;
  vendorId: string;
  documentId?: string;
  blocked: boolean;
  onBusy: (value: boolean) => void;
}) {
  const router = useRouter();
  const client = useQueryClient();
  const [confirm, setConfirm] = useState<Action | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [token, setToken] = useState(estimate.quote_token);
  const url = token ? window.location.origin + "/quote/" + token : "";
  const canRevise = ["shared", "changes_requested", "expired"].includes(estimate.status);
  const labels = { share: "Create customer link", revise: "Create revised draft", revoke: "Revoke link" };
  const descriptions = {
    share: "The session must be published. This locks the saved revision and closes previous estimate links. Anyone with the link can see the prices, download this PDF and respond. Send the link yourself when ready.",
    revise: "This closes the current link and copies the items, pricing and terms into a new draft. The original revision stays on file.",
    revoke: "This permanently closes the customer link. Any recorded response stays on file.",
  };

  async function update(action: Action) {
    if (pending) return;
    setPending(true);
    onBusy(true);
    setError("");
    try {
      const path = "/sessions/" + estimate.session_id + "/estimates/";
      const result = await workspaceFetch<{ id: string; token?: string }>(vendorId, "/api" + path + estimate.id + "/share", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, version: estimate.version, documentId }),
      });
      setConfirm(null);
      setToken(result.token);
      void client.invalidateQueries({queryKey: queryKeys.reminders});
      if (action === "revise") router.push(path + result.id);
      else router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn’t update the link.");
      setPending(false);
      onBusy(false);
    }
  }

  return <div className="grid min-w-0 gap-3 border-t border-hairline pt-3">
    {url && <>
      <p className="font-medium">Customer link</p>
      <div className="flex flex-wrap items-center gap-2">
        <Input aria-label="Customer estimate link" className="min-w-0 flex-1 basis-52" value={url} readOnly onFocus={e => e.target.select()} />
        <Button variant="ink" onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setError("");
          } catch {
            setError("Select the link above and copy it manually.");
          }
        }}><Copy aria-hidden size={15} />{copied ? "Copied" : "Copy link"}</Button>
        <Button variant="outline" asChild><a target="_blank" rel="noreferrer" href={url}>Open link <ExternalLink aria-hidden size={15} /></a></Button>
      </div>
      <p className="text-caption text-body">Send this link to the customer. Anyone with it can view the estimate and PDF.</p>
    </>}
    {confirm ? <div className="grid gap-3 rounded-panel bg-accent-soft p-3">
      <p>{descriptions[confirm]}</p>
      <div className="flex flex-wrap gap-2">
        <Button loading={pending} disabled={pending || (confirm === "share" && (blocked || !documentId))} onClick={() => update(confirm)}>
          {labels[confirm]}
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => { setConfirm(null); setError(""); }}>Cancel</Button>
      </div>
    </div> : <div className="flex flex-wrap items-center gap-3">
      {estimate.status === "draft" && !url && <>
        <Button variant="ink" disabled={blocked || !documentId || pending} onClick={() => setConfirm("share")}>Share estimate</Button>
        {!documentId && !blocked && <span className="text-caption text-body">Generate a PDF for this saved version first.</span>}
      </>}
      {canRevise && <Button variant="outline" disabled={pending} onClick={() => setConfirm("revise")}>{labels.revise}</Button>}
      {url && <Button variant="ghost" disabled={pending} onClick={() => setConfirm("revoke")}>Revoke link</Button>}
    </div>}
    {error && <p role="alert" className="text-danger">{error}</p>}
  </div>;
}
