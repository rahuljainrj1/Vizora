"use client";

import { useRef, useState } from "react";
import { Check, FileText, FileUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { prepareUpload } from "@/lib/catalogue/client/prepare-upload";
import { pdfError } from "@/lib/catalogue/model.mjs";

type Entry = { id: string; file: File; progress: number; state: "ready" | "sending" | "queued" | "failed"; label?: string; error?: string };
const hintFields = [
  { key: "catalogueName", label: "Catalogue name", example: "e.g. Spring finishes" },
  { key: "brand", label: "Manufacturer / brand", example: "e.g. Trueline" },
  { key: "category", label: "Product category", example: "e.g. Railings" },
  { key: "collection", label: "Collection", example: "e.g. Aluminium collection" },
] as const;

function fileSize(bytes: number) {
  return bytes >= 1024 ** 2 ? `${(bytes / 1024 ** 2).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
export function UploadDialog({ onClose, onQueued }: { onClose: () => void; onQueued: (jobId: string, fileName: string) => void }) {
  const [step, setStep] = useState(1);
  const [files, setFiles] = useState<Entry[]>([]);
  const [issues, setIssues] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [hints, setHints] = useState<Record<string, string>>({});
  const bodyRef = useRef<HTMLDivElement>(null);
  const upload = useRef<XMLHttpRequest | null>(null);
  const enabled = process.env.NEXT_PUBLIC_CATALOGUE_BROWSER === "1";
  const [local, setLocal] = useState(enabled);
  const controller = useRef<AbortController | null>(null);
  const cancelled = useRef(false);
  const queuedCount = files.filter(file => file.state === "queued").length;
  const allQueued = files.length > 0 && queuedCount === files.length;

  function showStep(next: number) {
    bodyRef.current?.scrollTo({ top: 0 });
    setStep(next);
  }

  function add(incoming: FileList) {
    const errors: string[] = [];
    const accepted: Entry[] = [];
    for (const file of Array.from(incoming)) {
      const problem = pdfError(file);
      if (problem) errors.push(file.name + " · " + problem);
      else accepted.push({ id: crypto.randomUUID(), file, progress: 0, state: "ready" });
    }
    setFiles(previous => [...previous, ...accepted]);
    setIssues(errors);
  }

  async function send(hints: FormData) {
    setBusy(true);
    cancelled.current = false;
    const patch = (id: string, next: Partial<Entry>) => setFiles(previous => previous.map(file => file.id === id ? { ...file, ...next } : file));
    for (const entry of files) {
      if (entry.state === "queued") continue;
      if (cancelled.current) break;
      patch(entry.id, { state: "sending", progress: 0, error: undefined });
      const body = new FormData();
      hints.forEach((value, key) => body.set(key, value));
      body.set("file", entry.file);
      try {
        controller.current = new AbortController();
        const payload = local ? body : await prepareUpload(body, controller.current.signal);
        controller.current.signal.throwIfAborted();
        const jobId = local ? await (await import("@/lib/catalogue/client/engine")).importCatalogue(
          body, controller.current.signal, (progress, label) => patch(entry.id, { progress, label })
        ) : await new Promise<string>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          upload.current = xhr;
          xhr.open("POST", "/api/catalogue");
          xhr.responseType = "json";
          xhr.upload.onprogress = event => {
            if (event.lengthComputable) patch(entry.id, { progress: Math.floor(event.loaded / event.total * 100) });
          };
          xhr.onload = () => xhr.status === 201 && typeof xhr.response?.data?.jobId === "string"
            ? resolve(xhr.response.data.jobId) : reject(new Error(xhr.response?.error || (xhr.status === 413 ? "The server rejected the file size. Try compressing or splitting the PDF." : "Could not queue the PDF (HTTP " + xhr.status + "). Check Uploaded documents before retrying.")));
          xhr.onerror = () => reject(new Error("Connection lost during upload."));
          xhr.onabort = () => reject(new Error("Upload cancelled. Check the document list if the file had already been sent."));
          xhr.send(payload);
        });
        patch(entry.id, { state: "queued", progress: 100 });
        onQueued(jobId, entry.file.name);
      } catch (error) {
        const message = (error as Error).message;
        patch(entry.id, {
          state: "failed",
          error: message.includes("20 MB") || cancelled.current ? message : message + " Maximum 20 MB per PDF.",
        });
      } finally {
        upload.current = null;
        controller.current = null;
      }
    }
    setBusy(false);
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <DialogContent className="flex max-h-[88dvh] max-w-xl flex-col gap-0 overflow-hidden bg-surface-card">
        <DialogHeader className="shrink-0 bg-surface-soft py-4 sm:py-5">
          <DialogTitle>Upload Catalogue</DialogTitle>
          <DialogDescription className="mt-1">{allQueued && local ? "Open Uploaded documents to check results and approve ready products." : allQueued ? "Track product extraction in Uploaded documents." :
            step === 1 ? "Import one or more searchable or scanned PDFs." : "Review your files and add optional catalogue details. Maximum 20 MB per PDF."}</DialogDescription>
        </DialogHeader>
        <form className="flex min-h-0 flex-1 flex-col"
          onSubmit={event => {
            event.preventDefault();
            if (step === 2 && !busy && files.length > queuedCount) void send(new FormData(event.currentTarget));
          }}>
          <div ref={bodyRef} className="grid min-h-0 content-start gap-4 overflow-y-auto overscroll-contain px-4 py-4 sm:gap-5 sm:px-6 sm:py-5">
            {enabled && step === 2 && !allQueued && <fieldset disabled={busy || queuedCount > 0} className="grid gap-2 text-detail">
              <legend className="mb-2 font-medium">Extract products using</legend>
              <label className="flex min-h-11 items-center gap-2"><input type="radio" checked={local} onChange={() => setLocal(true)} /> This browser</label>
              <label className="flex min-h-11 items-center gap-2"><input type="radio" checked={!local} onChange={() => setLocal(false)} /> Server worker</label>
              {local && <p className="text-caption text-muted">Keep this tab open. The PDF and extracted images are saved privately. Scanned pages can take several minutes.</p>}
            </fieldset>}
            <ol aria-label="Upload steps" className="grid grid-cols-2 gap-3">
              {["Select PDFs", "Import details"].map((label, index) => {
                const current = step === index + 1 && !allQueued;
                const completed = step > index + 1 || allQueued;
                return <li key={label} aria-current={current ? "step" : undefined}
                  className={cn("flex items-center gap-2 border-b-2 pb-2.5 text-detail font-medium",
                    current ? "border-accent text-ink" : completed ? "border-success/40 text-ink" : "border-hairline text-muted")}>
                  <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-caption",
                    current ? "bg-accent-soft text-accent" : completed ? "bg-success-soft text-success" : "bg-surface-soft text-muted")}>
                    {completed ? <Check size={14} aria-label="Complete" /> : index + 1}
                  </span>
                  {label}
                </li>;
              })}
            </ol>
            {step === 1 && <label
              className={cn("grid cursor-pointer justify-items-center gap-2 rounded-panel border border-dashed px-4 py-7 text-center transition-colors focus-within:ring-2 focus-within:ring-focus-ring sm:py-9",
                dragging ? "border-accent bg-accent-soft" : "border-hairline-strong bg-surface-soft hover:border-accent hover:bg-accent-soft")}
              onDragOver={event => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={event => { event.preventDefault(); setDragging(false); add(event.dataTransfer.files); }}>
              <span className="mb-1 grid size-11 place-items-center rounded-control bg-surface-card text-accent">
                <FileUp size={21} aria-hidden="true" />
              </span>
              <span className="text-detail font-semibold text-ink">Drag PDFs here or <span className="text-accent underline underline-offset-2">browse files</span></span>
              <span className="text-caption text-muted">PDF only · Maximum 20 MB per PDF</span>
              <input className="sr-only" type="file" multiple accept=".pdf,application/pdf" aria-label="Browse PDF files"
                onChange={event => { if (event.target.files) add(event.target.files); event.target.value = ""; }} />
            </label>}
            {step === 1 && issues.length > 0 && <ul role="alert" className="grid gap-1 rounded-control border border-danger/20 bg-danger-soft p-3 text-detail text-danger">
              {issues.map((issue, index) => <li key={index} className="break-words">{issue}</li>)}
            </ul>}
            {step === 2 && !allQueued && <fieldset disabled={busy} className="grid gap-3">
              <legend className="text-detail font-semibold text-ink">Catalogue details <span className="font-normal text-muted">(optional)</span></legend>
              <p className="mt-1 text-caption text-muted">These details apply to every PDF in this upload.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {hintFields.map(({ key, label, example }) => <label key={key} className="grid gap-1 text-label font-medium">
                  {label}<Input name={key} value={hints[key] ?? ""} onChange={event => setHints(previous => ({ ...previous, [key]: event.target.value }))} maxLength={500} placeholder={example} />
                </label>)}
              </div>
            </fieldset>}
            {files.length > 0 && <section aria-labelledby="upload-files-heading" className="grid gap-2">
              <h3 id="upload-files-heading" className="text-detail font-semibold text-ink">{files.length} {files.length === 1 ? "PDF" : "PDFs"} selected</h3>
              <ul aria-label="Selected PDFs" className="divide-y divide-hairline rounded-panel border border-hairline">
                {files.map(entry => <li key={entry.id} className="grid gap-2 p-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-control bg-surface-soft text-muted"><FileText size={16} aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1 basis-28">
                      <p className="break-words text-detail font-medium text-ink">{entry.file.name}</p>
                      <p className="text-caption tabular-nums text-muted">{fileSize(entry.file.size)}</p>
                    </div>
                    <Badge variant={entry.state === "failed" ? "danger" : entry.state === "queued" ? "success" : entry.state === "sending" ? "accent" : "outline"}>
                      {entry.state === "sending" ? (local ? entry.progress+"%" : entry.progress === 100 ? "Queuing" : `Uploading ${entry.progress}%`) :
                        entry.state === "queued" ? (local ? "Processed" : "Uploaded · Queued") : entry.state === "failed" ? "Failed" : "Ready"}
                    </Badge>
                    {!busy && entry.state !== "queued" && <Button type="button" size="icon" variant="ghost" className="size-8"
                      aria-label={`Remove ${entry.file.name}`} onClick={() => setFiles(previous => previous.filter(file => file.id !== entry.id))}><X size={16} /></Button>}
                  </div>
                  {entry.state === "sending" && <progress aria-label={`Upload progress for ${entry.file.name}`} className="h-1.5 w-full accent-accent" max={100} value={entry.progress} />}
                  {entry.state === "sending" && entry.label && <p role="status" className="text-caption text-muted">{entry.label}</p>}
                  {entry.error && <p role="alert" className="break-words text-detail text-danger">{entry.error}</p>}
                </li>)}
              </ul>
            </section>}
            {step === 2 && queuedCount > 0 && <p role="status" className="flex items-center gap-2 rounded-control bg-success-soft p-3 text-detail font-medium text-success">
              <Check size={16} aria-hidden="true" /> {queuedCount} {queuedCount === 1 ? "PDF" : "PDFs"} {local ? "processed" : "queued for extraction"}
            </p>}

          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-hairline bg-surface-soft px-4 py-3 sm:px-6">
            {step === 1 ? <>
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="button" disabled={!files.length} onClick={() => showStep(2)}>Continue</Button>
            </> : busy ? <Button type="button" variant="outline" onClick={() => { cancelled.current = true; upload.current?.abort(); controller.current?.abort(); }}>Cancel remaining uploads</Button> : <>
              {queuedCount === 0 && <Button type="button" variant="outline" onClick={() => showStep(1)}>Back</Button>}
              {queuedCount > 0 && <Button type="button" variant={allQueued ? "default" : "outline"} onClick={onClose}>View uploads</Button>}
              {!allQueued && <Button type="submit" disabled={!files.length}>{files.some(file => file.state === "failed") ? "Retry remaining uploads" : "Upload and process"}</Button>}
            </>}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
