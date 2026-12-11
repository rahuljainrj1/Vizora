"use client";

import {
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  Inbox,
  Info,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative block overflow-hidden rounded-md bg-surface-elevated",
        "after:absolute after:inset-0 after:-translate-x-full after:animate-[ui-shimmer_1.6s_infinite] after:bg-gradient-to-r after:from-transparent after:via-surface-soft/70 after:to-transparent motion-reduce:after:animate-none",
        className,
      )}
    />
  );
}

export function LoadingSpinner({ className }: { className?: string }) {
  return (
    <LoaderCircle
      aria-hidden="true"
      className={cn("size-4 animate-spin motion-reduce:animate-none", className)}
    />
  );
}

export function WorkspaceLoading() {
  return (
    <div
      role="status"
      aria-label="Loading workspace"
      className="grid min-h-[480px] overflow-hidden rounded-panel border border-hairline bg-surface-soft shadow-xs desktop:grid-cols-[minmax(270px,0.78fr)_minmax(0,1.4fr)]"
    >
      <div className="space-y-3 border-hairline p-4 desktop:border-r">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
        <div className="space-y-2 pt-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-20 w-full" />
          ))}
        </div>
      </div>
      <div className="hidden space-y-5 bg-canvas p-6 desktop:block xl:p-8">
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-64 w-full rounded-panel" />
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
      <span className="sr-only">Loading workspace…</span>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  children,
  compact = false,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  children?: ReactNode;
  compact?: boolean;
  action?: ReactNode;
  className?: string;
}) {
  if (compact) return (
    <div className={cn("rounded-panel border border-dashed border-hairline-strong bg-surface-elevated px-5 py-10 text-center", className)}>
      <h3 className="mb-1 text-detail font-semibold text-ink">{title}</h3>
      <div className="text-caption text-body">{description}{children}{action}</div>
    </div>
  );
  return (
    <div
      className={cn(
        "flex min-h-64 flex-col items-center justify-center rounded-panel border border-dashed border-hairline-strong bg-surface-soft px-6 py-10 text-center",
        className,
      )}
    >
      <span className="mb-4 grid size-12 place-items-center rounded-panel border border-hairline bg-surface-card text-muted">
        {icon ?? <Inbox className="size-5" aria-hidden="true" />}
      </span>
      <h2 className="text-h4 font-semibold text-ink">{title}</h2>
      {description && <p className="mt-2 max-w-sm text-detail leading-6 text-muted">{description}</p>}
      {children}
      {action ? <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description,
  onRetry,
  className,
}: {
  title?: string;
  description: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex min-h-56 flex-col items-center justify-center rounded-panel border border-danger/25 bg-danger-soft/50 px-6 py-8 text-center",
        className,
      )}
    >
      <span className="mb-4 grid size-12 place-items-center rounded-panel border border-danger/20 bg-surface-soft text-danger">
        <CircleAlert className="size-5" aria-hidden="true" />
      </span>
      <h2 className="text-h4 font-semibold text-ink">{title}</h2>
      <p className="mt-2 max-w-md text-detail leading-6 text-body">{description}</p>
      {onRetry ? (
        <Button
          type="button" variant="outline" onClick={onRetry} className="mt-5"
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function InlineAlert({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: "info" | "success" | "warning" | "danger";
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const Icon = {
    info: Info,
    success: CheckCircle2,
    warning: AlertTriangle,
    danger: CircleAlert,
  }[tone];

  return (
    <div
      role={tone === "danger" || tone === "warning" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-control border px-4 py-3 text-detail",
        tone === "info" && "border-hairline bg-surface-card text-body",
        tone === "success" && "border-success/20 bg-success-soft text-success",
        tone === "warning" && "border-warning/20 bg-warning-soft text-warning",
        tone === "danger" && "border-danger/25 bg-danger-soft text-danger",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className={cn("leading-6", title && "mt-0.5")}>{children}</div>
      </div>
    </div>
  );
}
