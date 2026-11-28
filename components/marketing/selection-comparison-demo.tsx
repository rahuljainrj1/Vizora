"use client";

import Image from "next/image";
import { ArrowRight, Check, Plus } from "lucide-react";
import { useState } from "react";
import { demoSelectionPath, sampleSelection } from "@/components/marketing/sample-selection";
import { ShareSelectionButton } from "@/components/session/share-selection-button";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

const { products, session } = sampleSelection;
const attributes = [
  { label: "Material", key: "material_type" },
  { label: "Finish", key: "finish_color" },
] as const;

export function SelectionComparisonDemo({
  shortlistedIds,
  onShortlistChange,
  onViewSales,
}: {
  shortlistedIds: string[];
  onShortlistChange: (ids: string[]) => void;
  onViewSales: () => void;
}) {
  const [pair, setPair] = useState([products[0], products[1]]);
  const shortlist = products.filter((product) => shortlistedIds.includes(product.id));

  function toggleShortlist(productId: string) {
    onShortlistChange(shortlistedIds.includes(productId)
      ? shortlistedIds.filter((id) => id !== productId)
      : [...shortlistedIds, productId]);
  }

  return (
    <div>
      <header className="flex items-start justify-between gap-3 border-b border-hairline px-3 py-3 sm:px-5 sm:py-4">
        <div>
          <p className="text-xs font-medium text-body">{session.title}</p>
          <h3 className="mt-0.5 text-lg font-semibold tracking-tight text-ink sm:text-xl">Compare cabinet finishes</h3>
        </div>
        <ShareSelectionButton path={demoSelectionPath} />
      </header>
      <div className="px-2 py-3 sm:px-5 sm:py-4">
        <table className="w-full table-fixed border-collapse text-left text-sm">
          <caption className="sr-only">Side-by-side comparison of cabinet finishes</caption>
          <colgroup>
            <col className="w-[4.25rem] sm:w-[7.5rem]" />
            <col />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Attribute</span></th>
              {pair.map((product, index) => {
                const image = product.images[0];
                return (
                  <th key={index} scope="col" className="px-1 pb-3 align-top sm:px-3">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-md border border-hairline bg-surface-card sm:aspect-[21/9] sm:max-h-48">
                      <Image
                        src={image.public_url}
                        alt={image.alt_text ?? product.name}
                        fill
                        unoptimized
                        className="object-cover"
                      />
                    </div>
                    <span className="mt-2 block leading-snug text-ink sm:text-base">{product.name}</span>
                    <Select
                      aria-label={index === 0 ? "Change first finish" : "Change second finish"}
                      className="mt-2 h-11 border-hairline-strong bg-surface-soft px-1.5 font-medium focus-visible:ring-2 focus-visible:ring-ink sm:px-3"
                      value=""
                      onChange={(event) => {
                        const replacement = products.find((item) => item.id === event.target.value);
                        if (replacement) setPair(pair.map((item, position) => position === index ? replacement : item));
                      }}
                    >
                      <option value="" disabled>Change finish</option>
                      {products.filter((item) => !pair.includes(item)).map((item) => (
                        <option key={item.id} value={item.id}>{item.name}</option>
                      ))}
                    </Select>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {attributes.map(({ label, key }) => (
              <tr key={key} className="border-t border-hairline">
                <th scope="row" className="px-1 py-2 font-medium text-body sm:px-3">{label}</th>
                {pair.map((product) => (
                  <td key={product.id} className="px-1 py-2 wrap-break-word text-ink sm:px-3">{product[key] ?? "On request"}</td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-hairline">
              <th scope="row"><span className="sr-only">Shortlist action</span></th>
              {pair.map((product) => {
                const saved = shortlistedIds.includes(product.id);
                return (
                  <td key={product.id} className="px-1 pt-3 sm:px-3">
                    <Button
                      type="button"
                      variant={saved ? "outline" : "ink"}
                      aria-label={`Save ${product.name} to shortlist`}
                      aria-pressed={saved}
                      onClick={() => toggleShortlist(product.id)}
                      className="w-full gap-1 rounded-md px-1 aria-pressed:border-hairline-strong aria-pressed:bg-surface-card sm:w-auto sm:gap-2 sm:px-4"
                    >
                      {saved ? <Check size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
                      {saved ? "Saved" : "Shortlist"}
                    </Button>
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-hairline bg-surface-card px-3 py-3 sm:px-5">
        <div role="status" className="min-w-0 flex-1 basis-48">
          <p className="text-sm font-semibold text-ink">Shortlist ({shortlist.length})</p>
          <p className="mt-0.5 text-sm text-body">{shortlist.length ? shortlist.map((product) => product.name).join(", ") : "Save the finishes you’d like quoted."}</p>
        </div>
        {shortlist.length > 0 && (
          <Button type="button" variant="outline" className="rounded-md bg-surface-soft px-3" onClick={onViewSales}>
            View sales shortlist <ArrowRight size={16} aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}
