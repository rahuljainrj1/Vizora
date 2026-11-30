"use client";

import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function WorkspaceSplitView({
  list,
  detail,
  emptyDetail,
  mobileDetailOpen,
  onBack,
  listLabel = "Items",
  detailLabel = "Item details",
  className,
}: {
  list: ReactNode;
  detail: ReactNode;
  emptyDetail?: ReactNode;
  mobileDetailOpen: boolean;
  onBack: () => void;
  listLabel?: string;
  detailLabel?: string;
  className?: string;
}) {
  const backButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeMobileDetail = () => {
      if (!desktop.matches) return;
      onBack();
    };

    desktop.addEventListener("change", closeMobileDetail);
    return () => desktop.removeEventListener("change", closeMobileDetail);
  }, [onBack]);

  useEffect(() => {
    if (!mobileDetailOpen || !window.matchMedia("(max-width: 1023px)").matches) return;
    backButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileDetailOpen]);

  return (
    <div
      className={cn(
        "grid min-h-[480px] overflow-hidden rounded-panel border border-hairline bg-surface-soft shadow-xs lg:h-[calc(100dvh-13rem)] lg:grid-cols-[minmax(270px,0.78fr)_minmax(0,1.4fr)]",
        className,
      )}
    >
      <section
        aria-label={listLabel}
        className={cn(
          "scrollbar-thin min-h-0 min-w-0 overflow-y-auto border-hairline bg-surface-soft lg:border-r",
          mobileDetailOpen ? "hidden lg:block" : "block",
        )}
      >
        {list}
      </section>

      <section
        aria-label={detailLabel}
        className={cn(
          "min-h-0 min-w-0 bg-canvas",
          mobileDetailOpen
            ? "fixed inset-0 z-40 overflow-y-auto pb-[max(1rem,env(safe-area-inset-bottom))] lg:static lg:z-auto lg:block lg:overflow-y-auto"
            : "hidden lg:block lg:overflow-y-auto",
        )}
      >
        {mobileDetailOpen ? (
          <div className="sticky top-0 z-10 flex min-h-14 items-center gap-3 border-b border-hairline bg-canvas/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-md lg:hidden">
            <button
              ref={backButtonRef}
              type="button"
              onClick={onBack}
              className="inline-flex min-h-11 items-center gap-2 rounded-control px-2 text-sm font-medium text-body transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to list
            </button>
            <span className="truncate text-xs font-medium text-muted">{detailLabel}</span>
          </div>
        ) : null}
        <div className="mx-auto min-h-full max-w-4xl p-4 sm:p-6 lg:p-6 xl:p-8">
          {detail ?? emptyDetail}
        </div>
      </section>
    </div>
  );
}
