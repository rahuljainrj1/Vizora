import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function WorkspaceSplitView({
  list,
  detail,
  emptyDetail,
  listHidden = false,
  listFooter,
  listLabel = "Items",
  detailLabel = "Item details",
  className,
}: {
  list: ReactNode;
  detail: ReactNode;
  emptyDetail?: ReactNode;
  listHidden?: boolean;
  listFooter?: ReactNode;
  listLabel?: string;
  detailLabel?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid h-[calc(100dvh-3.5rem)] grid-rows-[minmax(0,1fr)] overflow-hidden bg-surface-soft",
        listHidden ? "grid-cols-1" : "grid-cols-[minmax(7.5rem,1fr)_minmax(0,2fr)] sm:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)] lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]",
        className,
      )}
    >
      {!listHidden ? (
        <section aria-label={listLabel} className="flex min-h-0 min-w-0 flex-col border-r border-hairline">
          <div className="scrollbar-thin min-h-0 flex-1 overflow-auto">{list}</div>
          {listFooter ? <div className="border-t border-hairline">{listFooter}</div> : null}
        </section>
      ) : null}

      <section aria-label={detailLabel} className="scrollbar-thin min-h-0 min-w-0 overflow-auto bg-canvas">
        <div className="min-h-full min-w-0 p-3 [overflow-wrap:anywhere] sm:p-5 xl:p-6">
          {detail ?? emptyDetail}
        </div>
      </section>
    </div>
  );
}
