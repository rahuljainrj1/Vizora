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
import { confidenceBand, taxonomy } from "@/lib/catalogue/identification.mjs";
import type { Fields, ReviewCandidate } from "@/lib/catalogue/types";
import { apiFetch } from "@/lib/client-api";

export function catalogueAction(data: object) {
  return apiFetch("/api/catalogue", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
}

export function ReviewDialog({ candidate, mergeCandidates, onClose, onChange }: {
  candidate: ReviewCandidate; mergeCandidates: ReviewCandidate[]; onClose: () => void; onChange: (notice?: string) => void;
}) {
  const [revision, setRevision] = useState<"split" | "merge" | null>(null);
  const [secondName, setSecondName] = useState("");
  const [secondSku, setSecondSku] = useState("");
  const [fields, setFields] = useState(candidate.fields);
  const [image, setImage] = useState<File | null>(null);
  const [sourceImage, setSourceImage] = useState<number | null>(null);
  const [removeImage, setRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(candidate.updated_at);
  const [imageSaved, setImageSaved] = useState(false);
  const readOnly = candidate.status === "rejected";
  const sources = candidate.original.sources ?? [];
  const selectedImageUrl = sourceImage === null ? candidate.imageUrl : sources[sourceImage]?.imageUrl;
  const displayedImageUrl = (!removeImage ? selectedImageUrl : null) ?? candidate.previewUrl;
  const usingSourcePage = !!displayedImageUrl && (removeImage || !selectedImageUrl ||
    sourceImage === null && candidate.asset_metadata.origin === "source_page_fallback");
  const pages = [...new Set([candidate.source_page, ...sources.map(source => source.page)])];
  const categoryOptions = Object.keys(taxonomy);
  const subcategoryOptions = Object.keys(taxonomy[fields.category as keyof typeof taxonomy] ?? {});
  const warnings = [
    !fields.sku && "Missing SKU. Approval assigns a Vizora reference.",
    !displayedImageUrl && !image && !imageSaved && "Missing product image.",
    (!fields.category || candidate.original.confidence === "low" && fields.category === candidate.original.fields.category) && "Verify the product category.",
    candidate.original.categoryHint && fields.category !== candidate.original.categoryHint && `Upload category suggestion: ${candidate.original.categoryHint}`,
    !fields.material && "Missing material information.",
    candidate.asset_metadata.associationConfidence && candidate.asset_metadata.associationConfidence !== "high" && !image && !imageSaved && !removeImage && sourceImage === null && "Verify that the extracted image depicts this product.",
  ].filter(Boolean);

  async function revise(operation: "split" | "merge" | "ignore") {
    setBusy(true);
    setError("");
    try {
      const target = { id: candidate.id, version };
      if (operation === "split") {
        await catalogueAction({ ...target, action: operation, fields, second: { name: secondName, sku: secondSku } });
      } else if (operation === "merge") {
        await catalogueAction({ ...target, action: operation, fields, others: mergeCandidates.map(item => item.id) });
      } else {
        await catalogueAction({ ...target, action: operation });
      }
      onChange({ split: "Second product added to the review queue.", merge: "Selected reviews merged.", ignore: "Candidate ignored." }[operation]);
      onClose();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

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
        if (sourceImage !== null) {
          const result = await catalogueAction({ action: "sourceImage", id: candidate.id, version: currentVersion, sourceIndex: sourceImage }) as { updated_at: string };
          currentVersion = result.updated_at;
          setVersion(currentVersion);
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
      <DialogDescription>{candidate.documentName} · {pages.length === 1 ? "Page" : "Pages"} {pages.join(", ")}</DialogDescription>
      <div className="flex flex-wrap gap-2">
        {candidate.original.method === "local-ocr" && <Badge variant="outline">Local OCR</Badge>}
        {candidate.original.scores && Object.entries(candidate.original.scores).map(([key, score]) =>
          <Badge key={key} variant={confidenceBand(score, candidate.original.thresholds) === "high" ? "outline" : "warning"}>
            {({ identification: "Identification", category: "Category", name: "Name", sku: "SKU", image: "Image", attributes: "Attributes" })[key as keyof NonNullable<ReviewCandidate["original"]["scores"]>]} · {score ? confidenceBand(score, candidate.original.thresholds) : "unavailable"}
          </Badge>)}
        <Badge variant={candidate.original.confidence === "low" ? "warning" : "outline"}>{candidate.original.confidence} extraction confidence</Badge>
      </div>
      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <section aria-label="Source evidence" className="space-y-4">
          <div className="border border-hairline bg-surface-card p-3">
            <h3 className="mb-2 text-sm font-semibold">Product image</h3>
            {displayedImageUrl && !imageSaved ? <>
              <img className="max-h-52 w-full object-contain" src={displayedImageUrl} alt={usingSourcePage ? "Source page used as product image" : "Extracted product"} />
              {usingSourcePage && <p className="mt-1 text-xs text-muted">Source page used as product image</p>}
            </> : <p className="py-5 text-sm text-muted">{imageSaved ? "Replacement uploaded" : "No image selected"}</p>}
            {!readOnly ? <div className="mt-2 flex flex-wrap items-end gap-2">
              <label className="grid min-w-0 flex-1 gap-1 text-xs font-medium">Replace image
                <Input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy}
                  onChange={event => { setImage(event.target.files?.[0] ?? null); setSourceImage(null); setRemove(false); }} />
              </label>
              {(selectedImageUrl || image || imageSaved) && <Button size="sm" variant="outline" disabled={busy || removeImage || usingSourcePage && !image}
                onClick={() => { setRemove(true); setImage(null); setSourceImage(null); setImageSaved(false); }}>
                {candidate.previewUrl ? "Use source page" : "Remove"}
              </Button>}
            </div> : null}
            {!readOnly && sources.some(source => source.imageUrl && source.imageUrl !== candidate.imageUrl) &&
              <div className="mt-3 flex flex-wrap gap-2">
                {sources.map((source, index) => source.imageUrl && <Button key={index} size="sm" variant={sourceImage === index ? "secondary" : "outline"}
                  disabled={busy} onClick={() => { setSourceImage(index); setImage(null); setRemove(false); setImageSaved(false); }}>
                  <img className="size-8 object-contain" src={source.imageUrl} alt="" />
                  Use image {index + 1} from page {source.page}
                </Button>)}
              </div>}
          </div>
          <div className="border border-hairline bg-surface-card p-3">
            <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm">
              <h3 className="font-semibold">Source page {candidate.source_page}</h3>
              {candidate.originalUrl ? <a className="underline" href={`${candidate.originalUrl}#page=${candidate.source_page}`} target="_blank" rel="noreferrer">Open original PDF</a> : null}
            </div>
            {candidate.previewUrl ? <a href={candidate.previewUrl} target="_blank" rel="noreferrer"><img className="w-full border border-hairline object-contain" src={candidate.previewUrl} alt={`Preview of page ${candidate.source_page}`} /></a> : null}
            <details className="mt-2 text-sm"><summary className="cursor-pointer">Original extraction</summary>
              <p className="mt-2 whitespace-pre-wrap break-words text-body">{candidate.original.evidence}</p>
              {sources.slice(1).map(source => <div key={`${source.page}-${source.ordinal}`} className="mt-2 break-words">
                {candidate.originalUrl ? <a className="underline" href={`${candidate.originalUrl}#page=${source.page}`} target="_blank" rel="noreferrer">Page {source.page}</a> : <span>Page {source.page}</span>}
                <p className="whitespace-pre-wrap">{source.evidence}</p>
              </div>)}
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
          <datalist id="review-catalogue-categories">{categoryOptions.map(value => <option key={value} value={value} />)}</datalist>
          <datalist id="review-catalogue-subcategories">{subcategoryOptions.map(value => <option key={value} value={value} />)}</datalist>
          <div className="grid gap-3 sm:grid-cols-2">
            {(Object.entries(fieldLabels) as [keyof Fields, string][]).map(([key, label]) => {
              const multiline = key === "description" || key === "specifications" || key === "variants";
              const score = candidate.original.fieldScores?.[key];
              const lowConfidence = score !== undefined && score > 0 &&
                fields[key] === candidate.fields[key] && confidenceBand(score, candidate.original.thresholds) === "low";
              const controlProps = {
                disabled: busy || readOnly, maxLength: multiline ? 8000 : 500, value: fields[key] ?? "",
                onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                  const value = event.target.value;
                  setFields(previous => ({ ...previous, [key]: value,
                    ...(key === "category" && value !== previous.category ? { subcategory: null } : {}) }));
                },
              };
              return <label key={key} className={`grid gap-1 text-sm font-medium ${multiline ? "sm:col-span-2" : ""}`}>
                {label}
                {multiline ? <Textarea {...controlProps} /> : <Input {...controlProps}
                  list={key === "category" ? "review-catalogue-categories" : key === "subcategory" ? "review-catalogue-subcategories" : undefined} />}
                {key === "variants" && <span className="text-xs text-muted">Enter one option per line. Use SKU | Label to include a variant SKU.</span>}
                {lowConfidence && <span className="text-xs text-amber-800">Low confidence</span>}
              </label>;
            })}
          </div>
        </section>
      </div>
      {revision && <section className="grid gap-3 border border-hairline bg-surface-card p-3" aria-label={revision === "split" ? "Split product" : "Merge products"}>
        {revision === "split" ? <>
          <p className="text-sm">Correct the first product above, then enter the second product. Both will remain in review.</p>
          <label className="grid gap-1 text-sm">Second product name<Input maxLength={500} value={secondName} disabled={busy} onChange={event => setSecondName(event.target.value)} /></label>
          <label className="grid gap-1 text-sm">Second product SKU<Input maxLength={500} value={secondSku} disabled={busy} onChange={event => setSecondSku(event.target.value)} /></label>
        </> : <>
          <p className="text-sm">Keep the fields above and merge the source evidence from these selected products.</p>
          <ul className="list-disc pl-5 text-sm">
            {mergeCandidates.map(item => <li key={item.id}>{item.fields.name || item.fields.sku || "Unnamed product"} · Page {item.source_page}</li>)}
          </ul>
        </>}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={busy} onClick={() => setRevision(null)}>Cancel</Button>
          <Button size="sm" disabled={busy || revision === "split" && (!fields.name?.trim() || !secondName.trim())} onClick={() => void revise(revision)}>
            {revision === "split" ? "Create separate review" : "Confirm merge"}
          </Button>
        </div>
      </section>}
      {error ? <p role="alert" className="rounded-control bg-danger-soft p-3 text-sm text-danger">{error}</p> : null}
      {readOnly || revision ? null : <div className="sticky bottom-0 flex flex-wrap gap-2 border-t border-hairline bg-surface-soft py-3">
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" disabled={busy}>More actions <ChevronDown size={16} aria-hidden="true" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="z-[70]">
            <DropdownMenuItem disabled={!!image || removeImage || sourceImage !== null} onSelect={() => setRevision("split")}>Split product</DropdownMenuItem>
            {mergeCandidates.length > 0 && <DropdownMenuItem disabled={!!image || removeImage || sourceImage !== null} onSelect={() => setRevision("merge")}>Merge selected into this product</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => void revise("ignore")}>Ignore candidate</DropdownMenuItem>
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
