"use client";

/* eslint-disable @next/next/no-img-element -- The worker generates private signed previews. */

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useWorkspaceScope } from "@/components/app/query-provider";
import { Button } from "@/components/ui/button";
import { workspaceFetch } from "@/lib/client-api";

type PageLinks = { previewUrl: string | null; originalUrl: string | null };

export function SourcePagePreview({ documentId, pageCount, initialPage = 1, regions = [], initialLinks }: {
  documentId: string;
  pageCount: number;
  initialPage?: number;
  regions?: { page: number; box?: number[] }[];
  initialLinks?: PageLinks;
}) {
  const [page, setPage] = useState(initialPage);
  const scope = useWorkspaceScope();
  const showInitial = page === initialPage && !!initialLinks;
  const pageQuery = useQuery({
    queryKey: ["product-catalogue", "source-page", scope, documentId, page],
    queryFn: ({ signal }) => workspaceFetch<PageLinks>(
      scope, `/api/catalogue?view=page&document=${documentId}&page=${page}`, { signal }),
    enabled: !showInitial,
  });
  const links = showInitial ? initialLinks : pageQuery.data;
  const originalUrl = links?.originalUrl ?? initialLinks?.originalUrl;
  const previewUrl = links?.previewUrl;

  return <>
    <div className="mb-2 flex flex-wrap justify-between gap-2 text-detail">
      <h3 className="font-semibold">Source page {page}</h3>
      {originalUrl && <a className="underline" href={`${originalUrl}#page=${page}`} target="_blank" rel="noreferrer">Open original PDF</a>}
    </div>
    {pageCount > 1 && <div className="mb-2 flex items-center gap-2">
      <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous page</Button>
      <span className="text-caption">{page} / {pageCount}</span>
      <Button size="sm" variant="outline" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>Next page</Button>
    </div>}
    {previewUrl
      ? <a className="relative block" href={previewUrl} target="_blank" rel="noreferrer"><img className="w-full border border-hairline object-contain" src={previewUrl} alt={`Preview of page ${page}`} />
        {regions.filter(region => region.page === page && region.box?.length === 4).map(({ box = [] }, index) =>
          <span key={index} aria-label="Extracted region" role="img"
            className="pointer-events-none absolute border-2 border-[var(--ink-primary)] ring-2 ring-white"
            style={{ left: box[0] / 10 + "%", top: box[1] / 10 + "%", width: (box[2] - box[0]) / 10 + "%", height: (box[3] - box[1]) / 10 + "%" }} />)}
      </a>
      : <p className="text-detail text-muted">{pageQuery.isFetching ? "Loading preview…" :
          originalUrl ? "Preview unavailable. Open the original PDF to inspect this page." : "Source page unavailable."}</p>}
  </>;
}
