import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function WorkspaceSplitView({
  list,
  detail,
  emptyDetail,
  listHidden = false,
  listOnly = false,
  hideDetailOnMobile = false,
  hideListOnMobile = false,
  listFooter,
  listLabel = "Items",
  detailLabel = "Item details",
  insetDetail = true,
  className,
}: {
  list: ReactNode;
  detail: ReactNode;
  emptyDetail?: ReactNode;
  listHidden?: boolean;
  listOnly?: boolean;
  hideDetailOnMobile?: boolean;
  hideListOnMobile?: boolean;
  listFooter?: ReactNode;
  listLabel?: string;
  detailLabel?: string;
  insetDetail?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid h-[calc(100dvh-3.75rem)] grid-rows-[minmax(0,1fr)] overflow-hidden bg-surface-soft",
        listHidden || listOnly ? "grid-cols-1" : hideDetailOnMobile || hideListOnMobile
          ? "grid-cols-1 md:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)] lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]"
          : "grid-cols-[minmax(7.5rem,1fr)_minmax(0,2fr)] sm:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)] lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]",
        className,
      )}
    >
      {!listHidden ? (
        <section aria-label={listLabel} className={cn("flex min-h-0 min-w-0 flex-col border-r border-hairline", hideDetailOnMobile && "max-md:border-r-0", hideListOnMobile && "max-md:hidden")}>
          <div className="scrollbar-thin min-h-0 flex-1 overflow-auto">{list}</div>
          {listFooter ? <div className="border-t border-hairline">{listFooter}</div> : null}
        </section>
      ) : null}

      {!listOnly && <section aria-label={detailLabel} className={cn("scrollbar-thin min-h-0 min-w-0 overflow-auto bg-canvas", hideDetailOnMobile && !listHidden && "max-md:hidden")}>
        <div className={cn("min-h-full min-w-0 [overflow-wrap:anywhere]", insetDetail && "p-3 sm:p-5 xl:p-6")}>
          {detail ?? emptyDetail}
        </div>
      </section>}
    </div>
  );
}
