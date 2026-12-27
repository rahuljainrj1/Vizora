import type { Metadata } from "next";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { removalPreviews, selectedSku } from "@/lib/estimates/calculation";
import { getPublicQuote } from "@/lib/estimates/public-quote";
import { Decision } from "./decision";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Review your estimate", description: "Review the products and pricing prepared by your showroom.",
  robots: { index: false, follow: false }, referrer: "no-referrer",
};

export default async function QuotePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const quote = await getPublicQuote(token);
  if (!quote || !quote.totals.grandTotal) return <main className="vizora-page grid min-h-svh place-content-center gap-3">
    <h1 className="text-h2 font-semibold">This estimate is unavailable</h1>
    <p className="text-reading text-body">Ask the showroom for the latest link.</p>
  </main>;

  const { worksheet: { lines, pricing }, totals, sessions } = quote;
  const money = (amount: string | null) => {
    if (!amount) return "—";
    const [whole, decimal = ""] = amount.split(".");
    return pricing.currency + " " + BigInt(whole).toLocaleString(pricing.currency === "INR" ? "en-IN" : "en-US") + "." + decimal.padEnd(2, "0");
  };
  const total = money(totals.grandTotal);
  const previews = quote.status === "shared" ? removalPreviews(pricing, totals) : [];
  const options = lines.flatMap((line, index) => {
    const preview = previews[index];
    if (!line.productId || !preview) return [];
    const variant = line.snapshot?.variants.find(item => item.id === line.variantId);
    const name = [line.snapshot?.name ?? line.name, variant?.label, selectedSku(line)].filter(Boolean).join(" · ");
    return [{ name: (index + 1) + ". " + name, total: money(preview.total), saving: money(preview.saving) }];
  });
  const terms = [
    ["Notes", pricing.customerNotes], ["Pricing assumptions", pricing.customerAssumptions],
    ["Exclusions", pricing.customerExclusions], ["Decisions to confirm", pricing.customerDecisions],
  ];

  return <main className="vizora-page vizora-page-flow [--vizora-page-limit:var(--vizora-reading-max)] [overflow-wrap:anywhere]">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-detail font-semibold text-body">{sessions.vendors.business_name}</p>
        <h1 className="mt-1 text-h1 font-semibold">{sessions.title}</h1>
        <p className="mt-1 text-caption text-body">EST-{quote.estimate_number} · Revision {quote.revision} · {new Date(quote.shared_at).toLocaleDateString("en-IN", {dateStyle:"medium", timeZone:"UTC"})}</p>
      </div>
      <Button asChild variant="outline"><a href={"/api/quote/" + token}><Download aria-hidden size={16} />Download PDF</a></Button>
    </header>
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2 bg-accent-soft p-(--vizora-card-padding)">
        <h2 className="text-h4 font-semibold">Estimated total</h2>
        <strong className="text-h2 tabular-nums">{total}</strong>
      </div>
      <ul className="divide-y divide-hairline">
        {lines.map((line, index) => {
          const variant = line.snapshot?.variants.find(v => v.id === line.variantId);
          const details = [selectedSku(line), variant?.label, variant?.finish || line.snapshot?.finish, line.snapshot?.material].filter(Boolean);
          return <li key={line.id} className="flex flex-wrap items-baseline justify-between gap-2 p-(--vizora-card-padding)">
            <div className="grid min-w-0 flex-1 basis-48 gap-1">
              <strong className="text-reading">{line.snapshot?.name ?? line.name}</strong>
              {details.length > 0 && <p className="text-caption text-body">{details.join(" · ")}</p>}
              <p className="text-detail text-body">{line.quantity} {line.unit === "Custom" ? line.customUnit : line.unit} × {money(line.unitPrice)}</p>
            </div>
            <span className="text-detail font-semibold tabular-nums">{money(totals.lineTotals[index])}</span>
          </li>;
        })}
      </ul>
      <dl className="grid gap-2 border-t border-hairline p-(--vizora-card-padding) text-detail tabular-nums">
        {[["Products", money(totals.subtotal)], ["Additional charges",money(totals.additionalCharges)],
          ["Discount",money(totals.discount)], ["Tax (" + pricing.taxRate + "%)",money(totals.tax)], ["Total",total]].map(([label,value]) =>
          <div key={label} className="flex flex-wrap justify-between gap-1 last:border-t last:border-hairline last:pt-3 last:font-semibold">
            <dt>{label}</dt><dd>{label === "Discount" && totals.discount !== "0.00" ? "− " : ""}{value}</dd>
          </div>)}
      </dl>
    </Card>
    {terms.map(([label, value]) => value?.trim() && <section key={label}>
      <h2 className="text-h4 font-semibold">{label}</h2><p className="mt-1 whitespace-pre-wrap text-reading text-body">{value}</p>
    </section>)}
    <Card className="p-(--vizora-card-padding)">
      <Decision options={options} token={token} status={quote.status} total={total} />
    </Card>
  </main>;
}
