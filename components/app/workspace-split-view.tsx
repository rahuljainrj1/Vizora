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
      data-single={listHidden || listOnly || undefined}
      className={cn("vizora-split-view grid min-w-0 bg-surface-soft", className)}
    >
      {!listHidden ? (
        <section aria-label={listLabel} className={cn("vizora-split-list flex min-h-0 min-w-0 flex-col border-r border-hairline", hideDetailOnMobile && "touch-layout:border-r-0", hideListOnMobile && "touch-layout:hidden")}>
          <div className="scrollbar-thin min-h-0 flex-1 overflow-auto">{list}</div>
          {listFooter ? <div className="border-t border-hairline">{listFooter}</div> : null}
        </section>
      ) : null}

      {!listOnly && <section aria-label={detailLabel} className={cn("scrollbar-thin min-h-0 min-w-0 overflow-auto bg-canvas", hideDetailOnMobile && !listHidden && "touch-layout:hidden")}>
        <div className={cn("min-h-full min-w-0 [overflow-wrap:anywhere]", insetDetail && "vizora-page-gutter py-5")}>
          {detail ?? emptyDetail}
        </div>
      </section>}
    </div>
  );
}
