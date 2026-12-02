"use client";

import { useRef, useState } from "react";
import { FileUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { pdfError } from "@/lib/catalogue/model.mjs";

type Entry = { id: string; file: File; progress: number; state: "ready" | "sending" | "queued" | "failed"; error?: string };
const hintFields = { brand: "Manufacturer / brand", category: "Product category", catalogueName: "Catalogue name", collection: "Collection" };
export function UploadDialog({ onClose, onQueued }: { onClose: () => void; onQueued: () => void }) {
  const [step, setStep] = useState(1);
  const [files, setFiles] = useState<Entry[]>([]);
  const [issues, setIssues] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [hints, setHints] = useState<Record<string, string>>({});
  const upload = useRef<XMLHttpRequest | null>(null);
  const cancelled = useRef(false);
  const queuedCount = files.filter(file => file.state === "queued").length;
  const allQueued = files.length > 0 && queuedCount === files.length;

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
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          upload.current = xhr;
          xhr.open("POST", "/api/catalogue");
          xhr.responseType = "json";
          xhr.upload.onprogress = event => {
            if (event.lengthComputable) patch(entry.id, { progress: Math.floor(event.loaded / event.total * 100) });
          };
          xhr.onload = () => xhr.status === 201 && xhr.response?.data?.jobId
            ? resolve() : reject(new Error(xhr.response?.error || "Upload failed. Check the file and try again."));
          xhr.onerror = () => reject(new Error("Connection lost during upload."));
          xhr.onabort = () => reject(new Error("Upload cancelled. Check the document list if the file had already been sent."));
          xhr.send(body);
        });
        patch(entry.id, { state: "queued", progress: 100 });
        onQueued();
      } catch (error) {
        patch(entry.id, { state: "failed", error: (error as Error).message });
      } finally {
        upload.current = null;
      }
    }
    setBusy(false);
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-h-[90dvh] max-w-xl gap-4 overflow-y-auto p-5 sm:p-6">
        <DialogHeader className="space-y-2 px-0 pt-0 pb-4">
          <Badge variant="outline">{step === 1 ? "1 of 2 · Select PDFs" : "2 of 2 · Import details"}</Badge>
          <DialogTitle>Upload Catalogue</DialogTitle>
          <DialogDescription>{step === 1
            ? "Choose searchable or scanned product PDFs."
            : "Optional details apply to all files in this upload."}</DialogDescription>
        </DialogHeader>
        {step === 1 ? <>
          <label
            className={`grid cursor-pointer justify-items-center gap-2 rounded-panel border border-dashed p-8 text-center focus-within:ring-2 focus-within:ring-focus-ring ${dragging ? "border-accent bg-accent-soft" : "border-hairline-strong bg-surface-card"}`}
            onDragOver={event => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={event => { event.preventDefault(); setDragging(false); add(event.dataTransfer.files); }}
          >
            <FileUp className="size-6 text-accent" aria-hidden="true" />
            <span className="font-semibold">Drop PDFs here or browse files</span>
            <span className="text-xs text-muted">Multiple PDFs · Up to 20 MB each</span>
            <input className="sr-only" type="file" multiple accept=".pdf,application/pdf" aria-label="Browse PDF files"
              onChange={event => { if (event.target.files) add(event.target.files); event.target.value = ""; }} />
          </label>
          {issues.length ? <ul role="alert" className="text-sm text-red-700">{issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul> : null}
        </> : null}
        {files.length > 0 && <ul aria-label="Selected PDFs" className="max-h-52 divide-y divide-hairline overflow-y-auto rounded-panel border border-hairline">
          {files.map(entry => <li key={entry.id} className="p-3">
            <div className="flex items-center justify-between gap-3"><div className="min-w-0">
              <p className="break-all text-sm font-medium">{entry.file.name}</p>
              <p className="text-xs text-muted">{Math.max(1, Math.round(entry.file.size / 1024))} KB · {entry.state === "sending" ? (entry.progress === 100 ? "Saving and queuing" : `Uploading ${entry.progress}%`) : entry.state === "ready" ? "Ready" : entry.state === "queued" ? "Uploaded · Queued" : "Failed"}</p>
            </div>
              {!busy && entry.state !== "queued" ? <Button size="icon" variant="ghost" aria-label={`Remove ${entry.file.name}`} onClick={() => setFiles(previous => previous.filter(file => file.id !== entry.id))}><X size={16} /></Button> : null}
            </div>
            {entry.state === "sending" ? <progress aria-label={`Upload progress for ${entry.file.name}`} className="w-full" max={100} value={entry.progress} /> : null}
            {entry.error ? <p role="alert" className="text-sm text-danger">{entry.error}</p> : null}
          </li>)}
        </ul>}
        {step === 1 ? <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!files.length} onClick={() => setStep(2)}>Continue</Button>
        </div> : <form onSubmit={event => { event.preventDefault(); if (!busy && files.length > queuedCount) void send(new FormData(event.currentTarget)); }}>
          {queuedCount > 0 && <p role="status" className="mb-4 rounded-control border border-success/20 bg-success-soft p-3 text-sm text-success">
            {queuedCount === 1 ? "1 PDF queued." : `${queuedCount} PDFs queued.`} Track extraction in Uploaded documents.
          </p>}
          {!allQueued && <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(hintFields).map(([key, label]) => <label key={key} className="grid gap-1 text-sm font-medium">
              {label}<Input name={key} value={hints[key] ?? ""} onChange={event => setHints(previous => ({ ...previous, [key]: event.target.value }))} maxLength={500} disabled={busy} placeholder="Optional" />
            </label>)}
          </div>}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            {busy ? <Button type="button" variant="outline" onClick={() => { cancelled.current = true; upload.current?.abort(); }}>Cancel remaining uploads</Button> : <>
              {queuedCount === 0 && <Button type="button" variant="outline" onClick={() => setStep(1)}>Back</Button>}
              {queuedCount > 0 && <Button type="button" variant={allQueued ? "default" : "outline"} onClick={onClose}>View uploads</Button>}
              {!allQueued && <Button type="submit" disabled={!files.length}>{files.some(file => file.state === "failed") ? "Retry remaining uploads" : "Upload and process"}</Button>}
            </>}
          </div>
        </form>}
      </DialogContent>
    </Dialog>
  );
}
