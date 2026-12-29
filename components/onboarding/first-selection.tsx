"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useCopyToClipboard } from "@/components/app/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { workspaceFetch, ApiError } from "@/lib/client-api";
import { firstSelection, type FirstProduct } from "@/lib/onboarding/first-selection";
import { useInvalidateWorkspaceQueries } from "@/lib/queries";

type Published = { url: string; session: { id: string } };

export function FirstSelection({ vendorId, added, recent, busy, setBusy, onAdd }: {
  vendorId: string;
  added: FirstProduct[];
  recent: FirstProduct[];
  busy: boolean;
  setBusy: (value: boolean) => void;
  onAdd: () => void;
}) {
  const [changes, setChanges] = useState<Record<string, boolean>>({});
  const [customer, setCustomer] = useState("");
  const [published, setPublished] = useState<Published>();
  const [error, setError] = useState("");
  const sending = useRef(false);
  const { copy, copiedKey } = useCopyToClipboard();
  const invalidate = useInvalidateWorkspaceQueries();
  const rows = firstSelection(added, recent, changes);
  const ids = rows.filter(row => row.checked).map(row => row.id);

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || sending.current || !ids.length) return;
    sending.current = true;
    setBusy(true);
    setError("");
    const name = customer.trim();
    try {
      const result = await workspaceFetch<Published>(vendorId, "/api/sessions", {
        method: "POST", signal: AbortSignal.timeout(30_000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: name, title: name ? `${name} · Showroom selection` : "Showroom selection",
          publish: true, productIds: ids,
        }),
      });
      if (!result.url || !result.session?.id) throw new Error();
      setPublished(result);
      void invalidate();
    } catch (problem) {
      setError(problem instanceof ApiError && problem.status < 500 ? problem.message :
        "We couldn’t confirm whether the link was created. Check Customer Sessions before trying again.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (published) return <section className="grid min-w-0 gap-3" aria-label="Share customer selection">
    <h3 role="status" className="text-h4 font-semibold">Your customer link is ready</h3>
    <Input aria-label="Customer link" readOnly value={published.url} onFocus={event => event.target.select()} />
    <div className="flex flex-wrap gap-2">
      <Button variant="ink" onClick={() => void copy(published.url, "first", "Customer link copied")}>
        {copiedKey === "first" ? "Copied" : "Copy link"}
      </Button>
      <Button variant="outline" asChild><a target="_blank" rel="noreferrer"
        href={`https://wa.me/?text=${encodeURIComponent("Here are the products we looked at together. " + published.url)}`}>Share on WhatsApp</a></Button>
      <Button variant="ghost" asChild><a href={published.url} target="_blank" rel="noreferrer">Preview as customer</a></Button>
    </div>
    <Link className="text-detail font-semibold text-accent" href={`/sessions?session=${published.session.id}`}>View customer session</Link>
  </section>;

  return <form className="grid min-w-0 gap-3" onSubmit={publish}>
    <fieldset className="min-w-0" disabled={busy}>
      <legend className="text-h4 font-semibold">Choose products for your customer</legend>
      <p className="mt-1 text-detail text-body">Anyone with the link can review the checked products and share decisions.</p>
      <div className="mt-2 max-h-56 overflow-y-auto divide-y divide-hairline">
        {rows.map(row => <label key={row.id} className="flex min-h-11 cursor-pointer items-center gap-3 py-2 text-detail">
          <input type="checkbox" className="size-4 shrink-0 accent-[var(--accent-tan)]" checked={row.checked}
            onChange={event => setChanges({ ...changes, [row.id]: event.target.checked })} />
          <span className="min-w-0 [overflow-wrap:anywhere]">{row.name}{row.sku && <span className="text-muted"> · {row.sku}</span>}</span>
        </label>)}
      </div>
      <label className="mt-3 grid gap-1 text-detail">Customer name (optional)
        <Input value={customer} maxLength={80} onChange={event => setCustomer(event.target.value)} autoComplete="off" />
      </label>
    </fieldset>
    {error && <p role="alert" className="text-detail text-danger">{error} <Link className="underline" href="/sessions">Customer Sessions</Link></p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" variant="ink" disabled={!ids.length || busy} loading={busy}>Create customer link ({ids.length})</Button>
      <Button type="button" variant="outline" disabled={busy} onClick={onAdd}>{added.length ? "Add another product" : "Add a product"}</Button>
      <Button type="button" variant="ghost" asChild><Link href="/sessions?create=1">Use full catalogue</Link></Button>
    </div>
  </form>;
}
