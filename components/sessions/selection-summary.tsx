"use client";

/* eslint-disable @next/next/no-img-element */

import { queryKeys } from "@/lib/queries";
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { workspaceFetch } from "@/lib/client-api";
import { isUnresolved, statusLabels, type SelectionRow } from "@/lib/estimates/selection";
import type { ProductWithImages } from "@/lib/types";

const filters = ["All selections", "Confirmed", "Alternatives", "Undecided", "Included in estimate", "Not included in estimate"] as const;
type Filter = typeof filters[number];

function matches(row: SelectionRow, filter: Filter) {
  switch (filter) {
    case "Confirmed": return row.status === "confirmed";
    case "Alternatives": return row.status === "alternative";
    case "Undecided": return Boolean(row.question || isUnresolved(row.status));
    case "Included in estimate": return row.included;
    case "Not included in estimate": return !row.included;
    default: return true;
  }
}

export function SelectionSummary({ vendorId, sessionId, products }: {
  vendorId: string;
  sessionId: string;
  products: ProductWithImages[];
}) {
  const [filter, setFilter] = useState<Filter>("All selections");
  const path = `/api/sessions/${sessionId}/selections`;
  const summary = useQuery({
    queryKey: queryKeys.sessionSelections(vendorId, sessionId),
    queryFn: ({ signal }) => workspaceFetch<SelectionRow[]>(vendorId, path, { signal }),
    staleTime: 0,
    refetchOnMount: "always",
  });
  const productById = new Map(products.map((product) => [product.id, product]));
  const groups = new Map<string, { row: SelectionRow; product: ProductWithImages }[]>();
  for (const row of summary.data ?? []) {
    const product = productById.get(row.id);
    if (!product || !matches(row, filter)) continue;
    const category = product.category?.name ?? "Uncategorised";
    const entries = groups.get(category) ?? [];
    entries.push({ row, product });
    groups.set(category, entries);
  }

  return (
    <section aria-label="Customer selections" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-ink">Customer selections</h3>
        <Button type="button" size="sm" variant="ghost" disabled={summary.isFetching} onClick={() => void summary.refetch()}>
          Refresh selections
        </Button>
      </div>
      <div role="group" aria-label="Filter selections" className="flex flex-wrap gap-1.5">
        {filters.map((option) => (
          <Button
            key={option}
            type="button"
            size="sm"
            variant={filter === option ? "default" : "outline"}
            aria-pressed={filter === option}
            className="min-h-8 rounded-badge px-2.5 shadow-none"
            onClick={() => setFilter(option)}
          >
            {option}
          </Button>
        ))}
      </div>
      {summary.isPending && <p role="status" className="text-detail text-muted">Loading selections…</p>}
      {summary.isError && <p role="alert" className="text-detail text-destructive">{summary.data ? "Showing previously loaded selections. Refresh to check for changes." : "Couldn’t load selections. Try refreshing."}</p>}
      {summary.isSuccess && !groups.size && <p className="text-detail text-muted">No products match this filter.</p>}
      {[...groups].map(([category, entries]) => (
        <div key={category} className="grid gap-2">
          <h4 className="text-detail font-semibold text-body">{category}</h4>
          <ul className="divide-y divide-hairline rounded-control border border-hairline bg-surface-soft">
            {entries.map(({ row, product }) => {
              const image = product.images.find((entry) => entry.is_primary) ?? product.images[0];
              return (
                <li key={row.id} className="flex gap-3 p-3">
                  {image ? <img alt="" src={image.public_url} className="size-12 shrink-0 rounded-control object-cover" /> :
                    <div aria-hidden="true" className="size-12 shrink-0 rounded-control bg-surface-card" />}
                  <div className="grid min-w-0 flex-1 gap-2 text-detail">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong>{product.name}</strong>
                      {product.sku && <span className="text-caption text-muted">{product.sku}</span>}
                      <Badge variant={row.status === "confirmed" ? "accent" : "outline"}>{statusLabels[row.status]}</Badge>
                      {!row.selected && <Badge variant="outline">Outside shortlist</Badge>}
                      <Badge variant="outline">{row.included ? "Included in latest estimate" : "Not included in latest estimate"}</Badge>
                    </div>
                    {row.notes.map((note, index) => <p key={index} className="whitespace-pre-wrap break-words"><strong>Customer note</strong> · {note}</p>)}
                    {row.salesNote && <p className="whitespace-pre-wrap break-words"><strong>Internal salesperson note</strong> · {row.salesNote}</p>}
                    {row.question && <p className="whitespace-pre-wrap break-words"><strong>Unresolved question</strong> · {row.question}</p>}
                    <SalesNoteEditor key={row.noteVersion} row={row} productName={product.name}
                      path={path} vendorId={vendorId} onSaved={async () => { await summary.refetch(); }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}

function SalesNoteEditor({ row, productName, path, vendorId, onSaved }: {
  row: SelectionRow; productName: string; path: string; vendorId: string; onSaved: () => Promise<void>;
}) {
  const [salesNote, setSalesNote] = useState(row.salesNote);
  const [question, setQuestion] = useState(row.question);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFailure("");
    try {
      await workspaceFetch(vendorId, path, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: row.id, salesNote, question, noteVersion: row.noteVersion }),
      });
      await onSaved();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not save notes.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <details>
      <summary className="w-fit cursor-pointer text-caption text-accent underline">Edit sales notes</summary>
      <form className="mt-2 grid gap-2" onSubmit={(event) => void save(event)}>
        <label className="grid gap-1 text-label font-medium">Internal salesperson note
          <Textarea aria-label={`Internal salesperson note for ${productName}`} rows={2} maxLength={4000} value={salesNote}
            disabled={saving} onChange={(event) => setSalesNote(event.target.value)} />
        </label>
        <label className="grid gap-1 text-label font-medium">Unresolved question
          <Textarea aria-label={`Unresolved question for ${productName}`} rows={2} maxLength={4000} value={question}
            disabled={saving} onChange={(event) => setQuestion(event.target.value)} />
        </label>
        <Button size="sm" className="w-fit" loading={saving}
          disabled={salesNote === row.salesNote && question === row.question}>Save sales notes</Button>
        {failure && <p role="alert" className="text-destructive">{failure}</p>}
      </form>
    </details>
  );
}
