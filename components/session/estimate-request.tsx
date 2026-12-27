"use client";

import { useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { SharedProduct } from "@/lib/types";

type Props = {
  products: SharedProduct[];
  confirmed: string[];
  previous: string[];
  showroom: string;
  disabled: boolean;
  send: (ids: string[], requestId: string) => Promise<string | null>;
};

export function EstimateRequestButton({ products, confirmed, previous, showroom, disabled, send }: Props) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const retry = useRef<{ key: string; id: string } | null>(null);
  const ids = products.filter(p => selected.includes(p.id)).map(p => p.id).sort();
  const unchanged = previous.length === ids.length && ids.every(id => previous.includes(id));

  async function submit() {
    if (busy || disabled || !ids.length || unchanged || ids.length > 300) return;
    const key = ids.join(",");
    if (retry.current?.key !== key) retry.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    try {
      const issue = await send(ids, retry.current.id);
      if (issue) {
        setError(issue);
        if (issue.includes("changed")) retry.current = null;
      } else {
        retry.current = null;
        setOpen(false);
      }
    } finally {
      setBusy(false);
    }
  }

  return <div className="flex flex-wrap items-center justify-between gap-3">
    {previous.length > 0 && <p role="status" className="flex items-center gap-2 text-detail">
      <CheckCircle2 size={16} aria-hidden />Estimate requested for {previous.length} {previous.length === 1 ? "product" : "products"}
    </p>}
    {products.length > 0 && <Button variant="ink" disabled={disabled} onClick={() => {
      const initial = previous.length ? previous : confirmed;
      setSelected(products.filter(p => !initial.length || initial.includes(p.id)).map(p => p.id));
      setError("");
      setOpen(true);
    }}>{previous.length ? "Review request" : "Request estimate"}</Button>}
    <Dialog open={open} onOpenChange={next => { if (!busy) setOpen(next); }}>
      <DialogContent className="max-h-[90dvh] gap-3 p-(--vizora-dialog-padding)">
        <DialogHeader className="p-0 pe-10">
          <DialogTitle>Which products should we price?</DialogTitle>
          <DialogDescription>{showroom} will see your request. You can still change your shortlist. This doesn’t place an order.</DialogDescription>
        </DialogHeader>
        {confirmed.length > 0 && confirmed.length < products.length && <div className="flex flex-wrap gap-2">
          <Button disabled={busy} variant="outline" onClick={() => setSelected(confirmed)}>Confirmed only ({confirmed.length})</Button>
          <Button disabled={busy} variant="outline" onClick={() => setSelected(products.map(p => p.id))}>All options ({products.length})</Button>
        </div>}
        <div className="divide-y divide-hairline">
          {products.map(product => <label key={product.id} className="flex min-h-11 cursor-pointer items-center gap-3 py-3">
            <input type="checkbox" disabled={busy} className="size-4 shrink-0" checked={ids.includes(product.id)}
              onChange={e => setSelected(e.target.checked ? [...ids, product.id] : ids.filter(id => id !== product.id))} />
            <span className="grid min-w-0 gap-1 text-detail [overflow-wrap:anywhere]">
              <strong>{product.name}</strong>
              <span className="text-caption text-body">{[product.sku, product.finish_color, confirmed.includes(product.id) ? "Confirmed" : "Still deciding", previous.includes(product.id) && "Previously requested"].filter(Boolean).join(" · ")}</span>
            </span>
          </label>)}
        </div>
        {previous.length > 0 && <p className="text-detail text-body">{unchanged ? "The showroom already has this request." : "Sending an update replaces the previous list for the showroom."}</p>}
        {ids.length > 300 && <p role="alert">Select up to 300 products.</p>}
        {error && <p role="alert" className="text-detail text-danger">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={() => setOpen(false)}>Close</Button>
          <Button loading={busy} disabled={disabled || !ids.length || unchanged || ids.length > 300} onClick={submit}>
            {previous.length ? "Update request" : "Send request"} ({ids.length})
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  </div>;
}
