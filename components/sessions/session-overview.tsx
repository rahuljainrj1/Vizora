/* eslint-disable @next/next/no-img-element */

import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { CustomerSessionSummary, SharedProduct } from "@/lib/types";

type SessionActivity = Pick<CustomerSessionSummary,
  "open_count" | "revisit_count" | "discussed_product_ids" | "created_at" | "last_opened_at"
>;

export function SessionOverview({
  session,
  activity,
  actions,
  heading: Heading = "h2",
}: {
  session: Pick<CustomerSessionSummary,
    "title" | "customer_name" | "shortlisted_product_ids" | "note_count" | "status"
  > & { products: Pick<SharedProduct, "id" | "name" | "images">[] };
  activity?: SessionActivity;
  actions?: ReactNode;
  heading?: "h2" | "h3";
}) {
  const firstProduct = session.products[0];
  const image = firstProduct?.images.find((item) => item.is_primary) ?? firstProduct?.images[0];
  const shortlistedIds = new Set(session.shortlisted_product_ids);
  const shortlisted = session.products.filter((product) => shortlistedIds.has(product.id));

  return (
    <div className="@container">
      <Card className={cn(
        "grid min-w-0 overflow-hidden rounded-none shadow-none @md:grid-cols-[minmax(8rem,25%)_minmax(0,1fr)] @3xl:grid-cols-[10rem_minmax(0,1fr)]",
        activity ? "grid-cols-1" : "grid-cols-[6rem_minmax(0,1fr)]",
      )}>
        <div className={cn("relative bg-surface-card", activity && "min-h-28 @md:min-h-0")}>
          {image ? (
            <img
              src={image.public_url}
              alt={image.alt_text ?? session.title}
              loading={activity ? "lazy" : undefined}
              decoding="async"
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            <div className="grid h-full min-h-28 place-items-center text-caption text-body">No image</div>
          )}
        </div>
        <div className="grid min-w-0 gap-4 p-3 @md:p-4">
          <div className="grid min-w-0 gap-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(14rem,0.85fr)]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
                <Heading className="text-reading font-semibold leading-snug break-words text-ink @md:text-h4">{session.title}</Heading>
                {activity && <Badge variant={session.status === "active" ? "accent" : "outline"}>{session.status}</Badge>}
              </div>
              {session.customer_name && <p className="mt-1 text-detail break-words text-body">{session.customer_name}</p>}
              <p className="mt-2 text-caption text-body">
                {session.products.length} {session.products.length === 1 ? "product" : "products"}
                {" · "}{session.note_count} {session.note_count === 1 ? "note" : "notes"}
              </p>
              <div className="mt-3">
                <p className="text-caption font-semibold text-body">Shortlist · {session.shortlisted_product_ids.length}</p>
                {shortlisted.length > 0 && (
                  <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                    {shortlisted.map((product) => (
                      <li key={product.id} className="max-w-full text-detail break-words text-ink">{product.name}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            {activity && (
              <div className="min-w-0 border-t border-hairline pt-3 @3xl:border-t-0 @3xl:border-l @3xl:pt-0 @3xl:pl-4">
                <dl className="grid grid-cols-3 gap-x-2 gap-y-1 text-body">
                  <ActivityMetric label="Opens" value={activity.open_count} />
                  <ActivityMetric label="Revisits" value={activity.revisit_count} />
                  <ActivityMetric label="Discussed" value={activity.discussed_product_ids.length} />
                </dl>
                <div className="mt-2 grid gap-1 text-caption text-body">
                  <p>Created {formatDate(activity.created_at)}</p>
                  <p>{activity.last_opened_at ? `Last opened ${formatDate(activity.last_opened_at)}` : "Not opened yet"}</p>
                </div>
              </div>
            )}
          </div>
          {actions && <div className="flex flex-wrap gap-2 border-t border-hairline pt-3">{actions}</div>}
        </div>
      </Card>
    </div>
  );
}

function ActivityMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="text-caption leading-4">{label}</dt>
      <dd className="text-h4 font-semibold tabular-nums text-ink">{value}</dd>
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
