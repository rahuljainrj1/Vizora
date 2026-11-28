/* eslint-disable @next/next/no-img-element */

import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { CustomerSessionSummary, SharedProduct } from "@/lib/types";

export function SessionOverview({
  session,
  actions,
}: {
  session: Pick<CustomerSessionSummary,
    "title" | "customer_name" | "shortlisted_product_ids" | "note_count" |
    "open_count" | "revisit_count" | "discussed_product_ids" | "status" |
    "created_at" | "last_opened_at"
  > & { products: Pick<SharedProduct, "id" | "name" | "images">[] };
  actions?: ReactNode;
}) {
  const firstProduct = session.products[0];
  const image = firstProduct?.images.find((item) => item.is_primary) ?? firstProduct?.images[0];
  const shortlistedIds = new Set(session.shortlisted_product_ids);
  const shortlisted = session.products.filter((product) => shortlistedIds.has(product.id));
  const metrics = [
    ["Opens", session.open_count],
    ["Revisits", session.revisit_count],
    ["Discussed", session.discussed_product_ids.length],
  ];

  return (
    <div className="@container">
      <Card className="grid min-w-0 overflow-hidden @md:grid-cols-[minmax(9rem,1fr)_2fr]">
        <div className="relative min-h-36 bg-surface-card @md:min-h-full">
          {image ? (
            <img
              src={image.public_url}
              alt={image.alt_text ?? session.title}
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            <div className="grid h-full min-h-36 place-items-center text-sm text-body">No image</div>
          )}
        </div>
        <div className="grid min-w-0 gap-4 p-4 @md:p-5">
          <div>
            <div className="mb-3 flex flex-wrap gap-1.5">
              <Badge variant={session.status === "active" ? "accent" : "outline"}>{session.status}</Badge>
              <Badge variant="default">{session.products.length} products</Badge>
              <Badge variant="default">{session.shortlisted_product_ids.length} shortlisted</Badge>
              <Badge variant="outline">{session.note_count} {session.note_count === 1 ? "note" : "notes"}</Badge>
            </div>
            <h3 className="text-xl font-semibold leading-tight tracking-tight text-ink">{session.title}</h3>
            {session.customer_name && <p className="mt-1 text-sm text-body">{session.customer_name}</p>}
          </div>
          {shortlisted.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-body">Customer shortlist</p>
              <ul className="flex flex-wrap gap-1.5">
                {shortlisted.map((product) => (
                  <li key={product.id} className="rounded-md bg-surface-card px-2 py-1 text-xs text-ink">{product.name}</li>
                ))}
              </ul>
            </div>
          )}
          <dl className="grid grid-cols-3 divide-x divide-hairline rounded-lg border border-hairline bg-surface-card/60 text-center">
            {metrics.map(([label, value]) => (
              <div key={label} className="flex min-w-0 flex-col-reverse py-2.5">
                <dt className="text-[11px] text-body">{label}</dt>
                <dd className="text-lg font-semibold tabular-nums text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-body">
            <p>Created {formatDate(session.created_at)}</p>
            <p>{session.last_opened_at ? `Last opened ${formatDate(session.last_opened_at)}` : "Not opened yet"}</p>
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      </Card>
    </div>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}
