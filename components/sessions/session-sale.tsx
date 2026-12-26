"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/option-select";
import { workspaceFetch } from "@/lib/client-api";
import { queryKeys } from "@/lib/queries";
import { currencies, lossReasons, normalizeAmount } from "@/lib/sale";
import type { CustomerSession } from "@/lib/types";
import { useSessionEstimates } from "./use-session-estimates";

export function SessionSale({ session }: { session: CustomerSession }) {
  const [editing, edit] = useState<CustomerSession | null>(null);
  const sale = session.sale;
  return <Card className="flex flex-row flex-wrap items-center justify-between gap-2 p-(--vizora-card-padding)">
    <div className="min-w-0 text-detail [overflow-wrap:anywhere]">
      <strong>{!sale ? "Sale outcome" : sale.result === "won" ? "Won · " + sale.currency + " " + sale.amount : "Lost · " + sale.reason}</strong>
      {sale && <p className="text-caption">Closed {new Date(sale.closedAt).toLocaleDateString("en-IN")}</p>}
    </div>
    <Button size="sm" variant="outline" onClick={() => edit(session)}>{sale ? "Edit outcome" : "Mark won or lost"}</Button>
    {editing && <SaleForm session={editing} close={() => edit(null)} />}
  </Card>;
}

export function SaleForm({ session, close, accepted }: {
  session: Pick<CustomerSession, "sale" | "sale_version" | "vendor_id" | "id" | "title" | "customer_name">;
  close: () => void;
  accepted?: { currency: string; amount: string; revision: number };
}) {
  const { sale, vendor_id, id } = session;
  const router = useRouter();
  const cache = useQueryClient();
  const quotes = useSessionEstimates(id, vendor_id, !accepted);
  const [result, setResult] = useState<string>(sale?.result ?? "won");
  const [currency, setCurrency] = useState<string>(sale?.result === "won" ? sale.currency : accepted?.currency ?? "INR");
  const [amount, setAmount] = useState(sale?.result === "won" ? sale.amount : accepted?.amount ?? "");
  const [reason, setReason] = useState<string>(sale?.result === "lost" ? sale.reason : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const options = quotes.data?.filter(q => q.grand_total && normalizeAmount(q.grand_total)) ?? [];

  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await workspaceFetch(vendor_id, "/api/sessions/outcome", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: id, version: session.sale_version, result, amount, currency, reason }),
      });
      await Promise.all([queryKeys.sessions, queryKeys.reminders].map(queryKey => cache.invalidateQueries({ queryKey })));
      router.refresh();
      close();
    } catch (e) {
      void cache.invalidateQueries({ queryKey: queryKeys.sessions });
      router.refresh();
      setError(e instanceof Error ? e.message : "Couldn’t save the outcome.");
      setBusy(false);
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Sale outcome</DialogTitle>
        <DialogDescription className="[overflow-wrap:anywhere]">{session.customer_name || session.title}</DialogDescription>
      </DialogHeader>
      <form className="grid min-w-0 gap-4 text-detail" onSubmit={event => { event.preventDefault(); void save(); }}>
        <OptionSelect label="Outcome" value={result} onValueChange={setResult} options={[
          {value:"won",label:"Won"}, {value:"lost",label:"Lost"}, ...(sale ? [{value:"open",label:"Reopen session"}] : []),
        ]} />
        {result === "won" && <>
          {accepted && <p className="text-caption text-body">Accepted revision {accepted.revision} · {accepted.currency} {accepted.amount}. Check the final order value before confirming.</p>}
          {!accepted && options.length > 0 && <OptionSelect label="Copy estimate total" placeholder="Copy an estimate total" value="" onValueChange={value => {
            const quote = options.find(q => q.id === value);
            if (quote?.grand_total) { setCurrency(quote.currency); setAmount(quote.grand_total); }
          }} options={options.map(q => ({value:q.id,label:"Rev " + q.revision + " · " + q.status + " · " + q.currency + " " + q.grand_total}))} />}
          <div className="grid gap-2">
            <label htmlFor="order-total">Final order value</label>
            <div className="grid gap-2 min-[481px]:grid-cols-[7rem_1fr]">
              <OptionSelect label="Currency" value={currency} onValueChange={setCurrency} options={currencies.map(value => ({value,label:value}))} />
              <Input id="order-total" required inputMode="decimal" placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)} />
            </div>
            {amount && !normalizeAmount(amount) && <p className="text-danger">Enter a positive value with up to two decimals, without commas.</p>}
          </div>
        </>}
        {result === "lost" && <OptionSelect label="Loss reason" placeholder="Why was the sale lost?" value={reason} onValueChange={setReason} options={lossReasons.map(value => ({value,label:value}))} />}
        <p className="text-caption text-body">{result === "open" ? "Removes this outcome from sales reports. Schedule a new reminder if needed." : "Closing clears reminders and keeps shared links available. No payment is recorded."}</p>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <Button type="submit" disabled={busy || (result === "won" && !normalizeAmount(amount)) || (result === "lost" && !reason)}>
          {busy ? "Saving…" : result === "open" ? "Reopen" : result === "won" ? "Confirm order" : "Mark lost"}
        </Button>
      </form>
    </DialogContent>
  </Dialog>;
}
