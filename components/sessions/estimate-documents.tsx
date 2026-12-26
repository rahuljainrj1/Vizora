"use client";

import { EstimateShare } from "./estimate-share";
import type { Estimate } from "@/lib/estimates/calculation";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { workspaceFetch } from "@/lib/client-api";
import type { EstimateDocumentEntry } from "@/lib/estimates/document-service";

export function EstimateDocuments({ path, vendorId, version, documents, blocked, estimate, onBusy }: {
  estimate: Estimate;
  onBusy: (value: boolean) => void;
  path: string;
  vendorId: string;
  version: number;
  documents: EstimateDocumentEntry[];
  blocked?: string;
}) {
  const router = useRouter();
  const [created, setCreated] = useState<EstimateDocumentEntry[]>([]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const latest = created[0];
  const history = [...new Map([...created, ...documents].map((document) => [document.id, document])).values()]
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const download = (id: string) => `${path}/${id}`;

  async function generate() {
    setGenerating(true);
    setError("");
    try {
      const document = await workspaceFetch<EstimateDocumentEntry>(vendorId, path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version }),
      });
      setCreated((current) => [document, ...current]);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not generate the PDF. Try again.");
      router.refresh();
    } finally {
      setGenerating(false);
    }
  }

  return (
    <section aria-label="Estimate PDFs" className="grid gap-2 text-detail">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" loading={generating} disabled={!!blocked || generating}
          onClick={() => void generate()}>Generate PDF</Button>
        {latest && (
          <a className="text-accent underline" href={download(latest.id)}>
            Download PDF for saved version {latest.estimate_version}
          </a>
        )}
      </div>
      {estimate.quote_token !== undefined && <EstimateShare estimate={estimate} vendorId={vendorId}
        documentId={history.find(doc => doc.status === "ready" && doc.estimate_version === version)?.id}
        blocked={!!blocked || generating} onBusy={onBusy} />}
      {blocked && <p className="text-muted">{blocked}</p>}
      {error && <p className="text-destructive" role="alert">{error}</p>}
      {!!history.length && (
        <details>
          <summary className="w-fit cursor-pointer font-medium">PDF history</summary>
          <ul className="mt-2 grid gap-2">
            {history.map((document) => {
              const date = document.generated_at ?? document.created_at;
              return (
                <li key={document.id} className="flex flex-wrap items-baseline gap-x-3">
                  <span>Saved version {document.estimate_version}</span>
                  <time className="text-muted" dateTime={date}>{new Date(date).toLocaleString()}</time>
                  {document.status === "ready" ? (
                    <a href={download(document.id)} className="text-accent underline">Download {document.id.slice(0, 8)}</a>
                  ) : <span className="text-muted">{document.status === "failed" ? "Generation failed" : "Generation pending"}</span>}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}
