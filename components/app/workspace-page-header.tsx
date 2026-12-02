import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type WorkspacePageHeaderProps = {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  backHref?: string;
  backLabel?: string;
  meta?: ReactNode;
  className?: string;
};

export function WorkspacePageHeader({
  title,
  description,
  actions,
  backHref,
  backLabel = "Back",
  meta,
  className,
}: WorkspacePageHeaderProps) {
  return (
    <header className={cn("mb-4 border-b border-hairline pb-3", className)}>
      {backHref ? (
        <Link
          href={backHref}
          className="group -ml-2 mb-1 inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-sm font-medium text-body transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
        >
          <ArrowLeft
            className="size-4 transition-transform duration-150 group-hover:-translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
            aria-hidden="true"
          />
          {backLabel}
        </Link>
      ) : null}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 className="min-w-0 text-balance break-words text-2xl font-semibold leading-8 tracking-[-0.02em] text-ink sm:text-[28px] sm:leading-9">
              {title}
            </h1>
            {meta ? (
              <div className="flex shrink-0 items-center gap-2">{meta}</div>
            ) : null}
          </div>

          {description ? (
            <p className="mt-1 max-w-2xl text-pretty text-sm leading-6 text-body">
              {description}
            </p>
          ) : null}
        </div>

        {actions ? (
          <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}