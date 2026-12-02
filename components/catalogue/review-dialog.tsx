"use client";

/* eslint-disable @next/next/no-img-element -- Private signed image URLs are rendered directly. */

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { fieldLabels } from "@/lib/catalogue/model.mjs";
import type { Fields, ReviewCandidate } from "@/lib/catalogue/types";
import { apiFetch } from "@/lib/client-api";

export function catalogueAction(data: object) {
  return apiFetch("/api/catalogue", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
}

export function ReviewDialog({ candidate, onClose, onChange }: {
  candidate: ReviewCandidate; onClose: () => void; onChange: (notice?: string) => void;
}) {
  const [fields, setFields] = useState(candidate.fields);
  const [image, setImage] = useState<File | null>(null);
  const [removeImage, setRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(candidate.updated_at);
  const [imageSaved, setImageSaved] = useState(false);
  const readOnly = candidate.status === "rejected";
  const warnings = [
    !fields.sku && "Missing SKU. Approval assigns a Vizora reference.",
    (!candidate.imageUrl && !image && !imageSaved || removeImage) && "Missing product image.",
    (!fields.category || candidate.original.confidence === "low" && fields.category === candidate.original.fields.category) && "Verify the product category.",
    !fields.material && "Missing material information.",
    candidate.asset_metadata.associationConfidence === "low" && !image && !imageSaved && !removeImage && "Verify that the extracted image depicts this product.",
  ].filter(Boolean);

  async function commit(action: "save" | "draft" | "approve" | "reject" | "duplicate" | "irrelevant") {
    setBusy(true);
    setError("");
    try {
      if (["save", "draft", "approve"].includes(action)) {
        let currentVersion = version;
        if (image) {
          const form = new FormData();
          form.set("file", image);
          form.set("id", candidate.id);
          form.set("version", currentVersion);
          const result = await apiFetch<{ updated_at: string }>("/api/catalogue?upload=image", { method: "POST", body: form });
          currentVersion = result.updated_at;
          setVersion(currentVersion);
          setImage(null);
          setImageSaved(true);
        }
        const result = await catalogueAction({ action: "save", id: candidate.id, version: currentVersion, fields, removeImage, draft: action === "draft" }) as { updated_at: string };
        setVersion(result.updated_at);
      }
      if (action !== "save" && action !== "draft") await catalogueAction({ action, ids: [candidate.id] });
      onChange({
        save: "Corrections saved.",
        draft: "Product moved to drafts.",
        approve: "Product added to your library.",
        reject: "Product rejected.",
        duplicate: "Product marked as a duplicate.",
        irrelevant: "Page skipped.",
      }[action]);
      onClose();
    } catch (failure) {
      setError((failure as Error).message);
      onChange();
    } finally {
      setBusy(false);
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent className="flex max-h-[94dvh] w-[96vw] max-w-5xl flex-col gap-4 overflow-y-auto p-5 sm:p-6">
      <DialogTitle className="pr-12">{readOnly ? "Rejected product" : "Review product"}</DialogTitle>
      <DialogDescription>{candidate.documentName} · Page {candidate.source_page}</DialogDescription>
      <div className="flex flex-wrap gap-2">
        {candidate.original.method === "local-ocr" && <Badge variant="outline">Local OCR</Badge>}
        <Badge variant={candidate.original.confidence === "low" ? "warning" : "outline"}>{candidate.original.confidence} extraction confidence</Badge>
      </div>
      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <section aria-label="Source evidence" className="space-y-4">
          <div className="border border-hairline bg-surface-card p-3">
            <h3 className="mb-2 text-sm font-semibold">Product image</h3>
            {candidate.imageUrl && !removeImage && !imageSaved ? <img className="max-h-52 w-full object-contain" src={candidate.imageUrl} alt="Extracted product" /> : <p className="py-5 text-sm text-muted">{imageSaved ? "Replacement uploaded" : "No image selected"}</p>}
            {!readOnly ? <div className="mt-2 flex flex-wrap items-end gap-2">
              <label className="grid min-w-0 flex-1 gap-1 text-xs font-medium">Replace image
                <Input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy}
                  onChange={event => { setImage(event.target.files?.[0] ?? null); setRemove(false); }} />
              </label>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => { setRemove(true); setImage(null); setImageSaved(false); }}>Remove</Button>
            </div> : null}
          </div>
          <div className="border border-hairline bg-surface-card p-3">
            <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm">
              <h3 className="font-semibold">Source page {candidate.source_page}</h3>
              {candidate.originalUrl ? <a className="underline" href={`${candidate.originalUrl}#page=${candidate.source_page}`} target="_blank" rel="noreferrer">Open original PDF</a> : null}
            </div>
            {candidate.previewUrl ? <a href={candidate.previewUrl} target="_blank" rel="noreferrer"><img className="w-full border border-hairline object-contain" src={candidate.previewUrl} alt={`Preview of page ${candidate.source_page}`} /></a> : null}
            <details className="mt-2 text-sm"><summary className="cursor-pointer">Original extraction</summary>
              <p className="mt-2 whitespace-pre-wrap break-words text-body">{candidate.original.evidence}</p>
              <dl className="mt-2 space-y-1">{Object.entries(candidate.original.fields).filter(([, value]) => value).map(([key, value]) =>
                <div key={key}><dt className="inline font-semibold">{fieldLabels[key as keyof Fields]} </dt><dd className="inline break-words">{value}</dd></div>)}</dl>
            </details>
          </div>
        </section>
        <section aria-label="Product details" className="space-y-4">
          {warnings.length || candidate.duplicates.length ? <ul className="list-disc border border-amber-200 bg-amber-50 py-2 pl-7 pr-2 text-sm text-amber-950">
            {warnings.map(warning => <li key={String(warning)}>{warning}</li>)}
            {candidate.duplicates.map((duplicate, index) => <li key={index}>{duplicate.reason} · {duplicate.name || "Unnamed product"}{duplicate.sku ? ` (${duplicate.sku})` : ""}</li>)}
          </ul> : null}
          <div className="grid grid-cols-2 gap-3">
            {(Object.entries(fieldLabels) as [keyof Fields, string][]).map(([key, label]) => {
              const multiline = key === "description" || key === "specifications";
              const Control = multiline ? Textarea : Input;
              return <label key={key} className={`grid gap-1 text-sm font-medium ${multiline ? "col-span-2" : ""}`}>
                {label}
                <Control disabled={busy || readOnly} maxLength={multiline ? 8000 : 500} value={fields[key] ?? ""}
                  onChange={event => setFields(previous => ({ ...previous, [key]: event.target.value }))} />
              </label>;
            })}
          </div>
        </section>
      </div>
      {error ? <p role="alert" className="rounded-control bg-danger-soft p-3 text-sm text-danger">{error}</p> : null}
      {readOnly ? null : <div className="sticky bottom-0 flex flex-wrap gap-2 border-t border-hairline bg-surface-soft py-3">
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" disabled={busy}>More actions <ChevronDown size={16} aria-hidden="true" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="z-[70]">
            <DropdownMenuItem onSelect={() => void commit("draft")}>Save as draft</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void commit("duplicate")}>Mark duplicate</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void commit("irrelevant")}>Skip page</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void commit("reject")}>Reject</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void commit("save")}>Save corrections</Button>
          <Button size="sm" disabled={busy || !fields.name?.trim()} onClick={() => void commit("approve")}>Approve product</Button>
        </div>
      </div>}
    </DialogContent>
  </Dialog>;
}
